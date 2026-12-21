import { normalizeBidStatus } from "@/lib/bid-status";
import { capableHolds } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";

export function seekLimitReached(limit: number | null | undefined, pendingCount: number) {
  return limit != null && pendingCount >= limit;
}

export function pendingSeekLimitMessage(profileNames: string[]) {
  const names = profileNames.filter(Boolean).join(", ");
  return names
    ? `This job was not added because the pending job limit was reached for ${names}.`
    : "This job was not added because the pending job limit was reached.";
}

export async function pendingBidCount(profileId: string) {
  const bids = await prisma.jobProfile.findMany({
    where: { profileId },
    select: { bidStatus: true },
  });
  return bids.filter((bid) => normalizeBidStatus(bid.bidStatus) === "pending").length;
}

export async function pendingSeekLimitBlock(
  accountId: string,
  stack: string,
  jobUrlId?: string,
) {
  if (!stack) return null;

  const profiles = await prisma.profile.findMany({
    where: {
      enabled: true,
      deletedStatus: false,
      accountHolds: { some: { accountId } },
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
  const matches = profiles.filter(
    (profile) =>
      capableHolds(profile.accountHolds).some((hold) => hold.accountId === accountId) &&
      profile.techSkills.some((skill) => skill.techSkillId === stack),
  );
  if (matches.length === 0) return null;

  const limited: string[] = [];
  let open = 0;
  for (const profile of matches) {
    if (jobUrlId) {
      const bid = await prisma.jobProfile.findUnique({
        where: { jobId_profileId: { jobId: jobUrlId, profileId: profile.id } },
        select: { id: true },
      });
      if (bid) continue;
    }
    const pending = await pendingBidCount(profile.id);
    if (seekLimitReached(profile.pendingSeekLimit, pending)) limited.push(profile.name);
    else open += 1;
  }

  if (open > 0 || limited.length === 0) return null;
  return pendingSeekLimitMessage(limited);
}
