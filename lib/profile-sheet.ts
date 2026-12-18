import { DriveActionError, driveForAccount } from "@/lib/google-resume-style";
import { findProfileJobSheet, profileSheetUrl } from "@/lib/google-job-sheet";
import { canHoldProfiles, profileHeldByAccount } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";

type HeldProfile = {
  id: string;
  name: string;
  deletedStatus: boolean;
  techSkills: { techSkillId: string }[];
  accountHold: { accountId: string; account: { permission: unknown } } | null;
};

export async function urlSheetForProfile(
  profile: HeldProfile,
): Promise<{ id: string; name: string; url: string } | { error: string; status: 400 | 404 | 502 }> {
  if (!profileHeldByAccount(profile)) {
    return { error: "That profile was not found.", status: 404 as const };
  }
  const accountId = profile.accountHold?.accountId ?? "";
  if (!accountId) {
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

  try {
    const drive = await driveForAccount(accountId);
    const spreadsheetId = await findProfileJobSheet(drive.token, drive.folderId, sheetName, previousNames);
    if (!spreadsheetId) {
      return { error: "This profile has no URL sheet yet.", status: 404 as const };
    }
    return { id: profile.id, name: profile.name, url: profileSheetUrl(spreadsheetId) };
  } catch (error) {
    const message =
      error instanceof DriveActionError || error instanceof Error
        ? error.message
        : "Could not open this Google Sheet.";
    return { error: message, status: 502 as const };
  }
}

export async function urlSheetsForJobGather(techSkillId: string, accountId: string) {
  const profiles = await prisma.profile.findMany({
    where: {
      enabled: true,
      deletedStatus: false,
      accountHold: { accountId },
      ...(techSkillId ? { techSkills: { some: { techSkillId } } } : {}),
    },
    orderBy: { name: "asc" },
    include: {
      techSkills: { select: { techSkillId: true } },
      accountHold: { select: { accountId: true, account: { select: { permission: true } } } },
    },
  });

  const sheets: Array<{ id: string; name: string; url: string }> = [];
  for (const profile of profiles) {
    if (!canHoldProfiles(profile.accountHold?.account.permission)) continue;
    const sheet = await urlSheetForProfile(profile);
    if ("url" in sheet && sheet.id && sheet.name) {
      sheets.push({ id: sheet.id, name: sheet.name, url: sheet.url });
    }
  }
  return sheets;
}
