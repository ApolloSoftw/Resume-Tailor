import { companyNameKey } from "@/lib/banned-company-text";
import { normalizeBidStatus, type BidStatus } from "@/lib/bid-status";
import { canHoldProfiles } from "@/lib/profile-admin";
import { asEducation, asWorkHistory, profileAddressLine } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";

export type BidWorkspaceProfile = {
  id: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  age: number | null;
  address: string;
  linkedinUrl: string;
  workHistory: Array<{
    role: string;
    company: string;
    location: string;
    startDate: string;
    endDate: string;
  }>;
  education: Array<{
    university: string;
    degree: string;
    major: string;
    startDate: string;
    endDate: string;
  }>;
};

export type BidWorkspaceJob = {
  id: string;
  date: string;
  link: string;
  profileId: string;
  status: BidStatus;
  reason: string;
  resumeLink: string;
  coverLetterLink: string;
  company: string;
  bannedCompany: boolean;
};

export type BidWorkspace = {
  userName: string;
  today: string;
  profiles: BidWorkspaceProfile[];
  jobs: BidWorkspaceJob[];
};

function dayKey(value: Date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(value);
}

export async function loadBidWorkspace(user: { id: string; name: string }): Promise<BidWorkspace> {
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
        orderBy: [{ jobUrl: { addedAt: "asc" } }, { id: "asc" }],
      })
    : [];
  const bannedKeys = new Set(
    (await prisma.bannedCompany.findMany({ select: { nameKey: true } })).map((company) => company.nameKey),
  );

  return {
    userName: user.name,
    today: dayKey(new Date()),
    profiles: records.map((profile) => ({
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
    })),
    jobs: bids.map((bid) => ({
      id: bid.id,
      date: dayKey(bid.jobUrl.addedAt),
      link: bid.jobUrl.companyApplicationLink,
      profileId: bid.profileId,
      status: normalizeBidStatus(bid.bidStatus),
      reason: bid.reason,
      resumeLink: bid.resumeJson.trim() ? "saved" : "",
      coverLetterLink: bid.coverLetterJson.trim() ? `/api/bid/results/${bid.id}/cover-letter` : "",
      company: bid.jobUrl.company,
      bannedCompany: bannedKeys.has(companyNameKey(bid.jobUrl.company)),
    })),
  };
}
