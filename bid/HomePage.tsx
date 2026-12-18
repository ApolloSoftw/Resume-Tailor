import { BidApplication, type BidJob, type BidProfile } from "@/bid/BidApplication";
import { normalizeBidStatus } from "@/lib/bid-status";
import type { SessionUser } from "@/lib/auth";
import { canHoldProfiles } from "@/lib/profile-admin";
import { asEducation, asWorkHistory, profileAddressLine } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";

function dayKey(value: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(value);
}

export async function BidHomePage({ user }: { user: SessionUser }) {
  const held = await prisma.accountProfile.findMany({
    where: { accountId: user.id, profile: { deletedStatus: false } },
    include: { account: { select: { permission: true } }, profile: true },
    orderBy: { createdAt: "asc" },
  });
  const records = held.filter((row) => canHoldProfiles(row.account.permission)).map((row) => row.profile);
  const profileIds = records.map((profile) => profile.id);
  const bids = profileIds.length
    ? await prisma.jobProfile.findMany({
        where: { profileId: { in: profileIds } },
        include: { jobUrl: true },
        orderBy: { bidDate: "asc" },
      })
    : [];

  const profiles: BidProfile[] = records.map((profile) => ({
    id: profile.id,
    name: profile.name,
    email: profile.email,
    password: profile.password,
    phone: profile.phone,
    age: profile.age,
    address: profileAddressLine(profile.address, profile.city, profile.state, profile.zipcode),
    linkedinUrl: profile.linkedinUrl,
    workHistory: asWorkHistory(profile.workHistory),
    education: asEducation(profile.education),
  }));
  const jobs: BidJob[] = bids.map((bid) => ({
    id: bid.id,
    date: dayKey(bid.bidDate),
    link: bid.jobUrl.companyApplicationLink,
    profileId: bid.profileId,
    status: normalizeBidStatus(bid.bidStatus),
    reason: bid.reason,
    resumeLink: bid.resumeJson.trim() ? "saved" : "",
    coverLetterLink: bid.coverLetterJson.trim() ? `/api/bid/results/${bid.id}/cover-letter` : "",
  }));

  return <BidApplication userName={user.name} profiles={profiles} jobs={jobs} today={dayKey(new Date())} />;
}
