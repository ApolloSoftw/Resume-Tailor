import { DriveActionError, driveForAccount } from "@/lib/google-resume-style";
import { findProfileJobSheet, profileSheetUrl } from "@/lib/google-job-sheet";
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

  let lastError = "This profile has no URL sheet yet.";
  let lastStatus: 400 | 404 | 502 = 404;
  for (const hold of holds) {
    try {
      const drive = await driveForAccount(hold.accountId);
      const spreadsheetId = await findProfileJobSheet(drive.token, drive.folderId, sheetName, previousNames);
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
  return { error: lastError, status: lastStatus };
}

export async function urlSheetsForJobGather(techSkillId: string, accountId: string) {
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
    const sheet = await urlSheetForProfile(profile);
    if ("url" in sheet && sheet.id && sheet.name) {
      sheets.push({ id: sheet.id, name: sheet.name, url: sheet.url });
    }
  }
  return sheets;
}
