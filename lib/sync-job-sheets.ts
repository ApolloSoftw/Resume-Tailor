import { withLock } from "@/lib/async-lock";
import { scheduleBidDocuments } from "@/lib/generate-bid-documents";
import { accessTokenForConnection } from "@/lib/google-oauth";
import { appendProfileJobSheet } from "@/lib/google-job-sheet";
import { pendingBidCount, seekLimitReached } from "@/lib/pending-seek-limit";
import { capableHolds } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";

export type SheetSyncResult = {
  sheets: string[];
  failures: string[];
  sheetNote: string;
  sheetError: string;
  needsRetry: boolean;
};

export function syncJobToSheets(
  jobUrlId: string,
  signer: { id: string; email: string; name?: string },
  already = true,
): Promise<SheetSyncResult | null> {
  return withLock(`job-sheet:${jobUrlId}`, () => syncJobSheet(jobUrlId, signer, already));
}

async function syncJobSheet(
  jobUrlId: string,
  signer: { id: string; email: string; name?: string },
  already: boolean,
): Promise<SheetSyncResult | null> {
  const job = await prisma.jobUrl.findUnique({ where: { id: jobUrlId } });
  if (!job) return null;

  const savedOnly = (sheetNote: string, sheetError = "", needsRetry = false): SheetSyncResult => ({
    sheets: [],
    failures: sheetError ? [sheetError] : [],
    sheetNote,
    sheetError,
    needsRetry,
  });

  const signerAccount = await prisma.account.findUnique({
    where: { id: signer.id },
    include: { googleConnection: true },
  });
  if (!signerAccount) {
    return savedOnly("Saved in the database. This account was not found.", "This account was not found.");
  }

  const profiles = await prisma.profile.findMany({
    where: {
      enabled: true,
      deletedStatus: false,
      accountHolds: { some: { accountId: signer.id } },
    },
    orderBy: { name: "asc" },
    include: {
      techSkills: { select: { techSkillId: true } },
      accountHolds: {
        orderBy: { createdAt: "asc" },
        include: { account: { select: { permission: true } } },
      },
    },
  });
  const heldProfiles = profiles.filter((profile) =>
    capableHolds(profile.accountHolds).some((hold) => hold.accountId === signer.id),
  );
  const matches = job.stack
    ? heldProfiles.filter((profile) => profile.techSkills.some((skill) => skill.techSkillId === job.stack))
    : [];
  if (heldProfiles.length === 0) {
    return savedOnly("Saved in the database. This account holds no enabled profile.");
  }
  if (matches.length === 0) {
    return savedOnly(
      "Saved in the database. No enabled profile held by this account matched this job's tech stack.",
    );
  }

  const date = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
  const drives = new Map<string, Promise<{ token: string; folderId: string } | { error: string }>>();
  const sheets: string[] = [];
  const failures: string[] = [];
  const skipped: string[] = [];
  const limited: string[] = [];
  const createdBidIds: string[] = [];

  for (const profile of matches) {
    const sheetName = `${profile.id}_${profile.name}`;
    const previousSheetName = `${profile.name}_${job.stack}`;
    const bid = await prisma.jobProfile.findUnique({
      where: { jobId_profileId: { jobId: jobUrlId, profileId: profile.id } },
    });
    if (bid) {
      skipped.push(profile.name);
      continue;
    }

    const pending = await pendingBidCount(profile.id);
    if (seekLimitReached(profile.pendingSeekLimit, pending)) {
      limited.push(profile.name);
      continue;
    }

    const existing = await prisma.jobSheetSync.findUnique({
      where: { jobUrlId_profileId: { jobUrlId, profileId: profile.id } },
    });
    if (existing?.status !== "synced") {
      const drive = await adminDrive(signerAccount, drives);
      if ("error" in drive) {
        failures.push(`${profile.name}: ${drive.error}`);
        continue;
      }
      try {
        await appendProfileJobSheet(
          drive.token,
          drive.folderId,
          sheetName,
          {
            date,
            platform: job.platform,
            companyApplicationLink: job.companyApplicationLink,
            company: job.company,
            role: job.role,
            jobPlatformLink: job.jobPlatformLink,
          },
          [previousSheetName],
        );
        await prisma.jobSheetSync.upsert({
          where: { jobUrlId_profileId: { jobUrlId, profileId: profile.id } },
          create: { jobUrlId, profileId: profile.id, sheetName, status: "synced", error: "" },
          update: { sheetName, status: "synced", error: "" },
        });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Could not update the Google Sheet.";
        failures.push(`${profile.name}: ${message}`);
        await prisma.jobSheetSync.upsert({
          where: { jobUrlId_profileId: { jobUrlId, profileId: profile.id } },
          create: { jobUrlId, profileId: profile.id, sheetName, status: "failed", error: message },
          update: { sheetName, status: "failed", error: message },
        });
        continue;
      }
    }

    try {
      const created = await prisma.jobProfile.create({
        data: {
          jobId: jobUrlId,
          profileId: profile.id,
          already,
          bidStatus: "pending",
          addedAt: new Date(),
        },
        select: { id: true },
      });
      createdBidIds.push(created.id);
      sheets.push(profile.name);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        skipped.push(profile.name);
        continue;
      }
      throw error;
    }
  }

  scheduleBidDocuments(createdBidIds);

  const addedNote = sheets.length > 0 ? `Added to ${sheets.join(", ")}.` : "";
  const skippedNote = skipped.length > 0 ? `Already added for ${skipped.join(", ")}.` : "";
  const limitedNote = limited.length > 0 ? `Pending job limit reached for ${limited.join(", ")}.` : "";
  const sheetError = failures.join(" ");
  const sheetNote = [addedNote, skippedNote, limitedNote].filter(Boolean).join(" ") || "Saved in the database.";
  return {
    sheets,
    failures,
    sheetNote,
    sheetError,
    needsRetry: failures.length > 0,
  };
}

function adminDrive(
  account: {
    id: string;
    email: string;
    driveFolderId: string;
    googleConnection: { folderId: string; refreshTokenEncrypted: string } | null;
  } | null | undefined,
  cache: Map<string, Promise<{ token: string; folderId: string } | { error: string }>>,
) {
  if (!account) return Promise.resolve({ error: "This profile is not assigned to an account." });
  const cached = cache.get(account.id);
  if (cached) return cached;
  const pending = loadAdminDrive(account);
  cache.set(account.id, pending);
  return pending;
}

async function loadAdminDrive(account: {
  email: string;
  driveFolderId: string;
  googleConnection: { folderId: string; refreshTokenEncrypted: string } | null;
}) {
  const connection = account.googleConnection;
  const folderId = account.driveFolderId || connection?.folderId || "";
  if (!connection) return { error: `${account.email} has no Google account connected.` };
  if (!folderId) return { error: `${account.email} has no destination folder.` };
  const token = await accessTokenForConnection(connection.refreshTokenEncrypted);
  return { token, folderId };
}
