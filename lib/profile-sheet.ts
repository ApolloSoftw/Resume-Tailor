import { DriveActionError, driveForAccount } from "@/lib/google-resume-style";
import { ensureProfileJobSheet, findProfileJobSheet, profileSheetUrl } from "@/lib/google-job-sheet";
import { capableHolds, canHoldProfiles, profileHeldByAccount, type ProfileHold } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";

type HeldProfile = {
  id: string;
  name: string;
  deletedStatus: boolean;
  techSkills: { techSkillId: string }[];
  accountHolds: ProfileHold[];
};

export async function urlSheetForProfile(
  profile: HeldProfile,
  preferredAccountId = "",
): Promise<{ id: string; name: string; url: string } | { error: string; status: 400 | 404 | 502 }> {
  if (!profileHeldByAccount(profile)) {
    return { error: "That profile was not found.", status: 404 as const };
  }
  const holds = capableHolds(profile.accountHolds);
  if (holds.length === 0) {
    return { error: "This profile is not assigned to an account.", status: 400 as const };
  }

  const sheetName = `${profile.id}_${profile.name}`;
  const stored = await prisma.jobSheetSync.findMany({
    where: { profileId: profile.id },
    select: { sheetName: true },
    distinct: ["sheetName"],
  });
  const previousNames = [
    ...stored.map((row) => row.sheetName),
    ...profile.techSkills.map((skill) => `${profile.name}_${skill.techSkillId}`),
  ];

  let lastError = "Could not open this Google Sheet.";
  let lastStatus: 400 | 404 | 502 = 502;
  let lookedUp = false;
  for (const hold of holds) {
    try {
      const drive = await driveForAccount(hold.accountId);
      const spreadsheetId = await findProfileJobSheet(drive.token, drive.folderId, sheetName, previousNames);
      lookedUp = true;
      if (spreadsheetId) {
        return { id: profile.id, name: profile.name, url: profileSheetUrl(spreadsheetId) };
      }
    } catch (error) {
      lastError =
        error instanceof DriveActionError || error instanceof Error
          ? error.message
          : "Could not open this Google Sheet.";
      lastStatus = 502;
    }
  }

  const creator = holds.find((hold) => hold.accountId === preferredAccountId) ?? holds[0];
  try {
    const drive = await driveForAccount(creator.accountId);
    const spreadsheetId = await ensureProfileJobSheet(drive.token, drive.folderId, sheetName, previousNames);
    return { id: profile.id, name: profile.name, url: profileSheetUrl(spreadsheetId) };
  } catch (error) {
    if (!lookedUp) {
      return {
        error:
          error instanceof DriveActionError || error instanceof Error
            ? error.message
            : lastError,
        status: lastStatus,
      };
    }
    return {
      error: error instanceof Error ? error.message : "Could not open this Google Sheet.",
      status: 502,
    };
  }
}

async function sheetsForHeldProfiles(techSkillId: string, accountId: string) {
  const profiles = await prisma.profile.findMany({
    where: {
      enabled: true,
      deletedStatus: false,
      accountHolds: { some: { accountId } },
      ...(techSkillId ? { techSkills: { some: { techSkillId } } } : {}),
    },
    orderBy: { name: "asc" },
    include: {
      techSkills: { select: { techSkillId: true } },
      accountHolds: {
        orderBy: { createdAt: "asc" },
        select: {
          accountId: true,
          createdAt: true,
          account: { select: { permission: true } },
        },
      },
    },
  });

  const sheets: Array<{ id: string; name: string; url: string }> = [];
  for (const profile of profiles) {
    const hold = profile.accountHolds.find((item) => item.accountId === accountId);
    if (!canHoldProfiles(hold?.account.permission)) continue;
    const sheet = await urlSheetForProfile(profile, accountId);
    if ("url" in sheet && sheet.id && sheet.name) {
      sheets.push({ id: sheet.id, name: sheet.name, url: sheet.url });
    }
  }
  return sheets;
}

export async function urlSheetsForJobGather(techSkillId: string, accountId: string) {
  const sheets = await sheetsForHeldProfiles(techSkillId, accountId);
  if (sheets.length > 0 || !techSkillId) return sheets;
  return sheetsForHeldProfiles("", accountId);
}
