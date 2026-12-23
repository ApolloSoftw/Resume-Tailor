import { ProfileBid, type BidHistoryItem, type BidJob, type ResumeStyleOption } from "@/admin/ProfileBid";
import { normalizeBidStatus } from "@/lib/bid-status";
import { asWorkHistory } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { newYorkDateKey } from "@/lib/new-york-day";
import { platformJobLink } from "@/lib/resume-job-link";
import { redirect } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [profile, styles, coverLetterStyles, styleProfiles] = await Promise.all([
    prisma.profile.findUnique({
      where: { id },
      include: {
        resumeStyle: { select: { id: true, name: true } },
        coverLetterStyle: { select: { id: true, name: true } },
        jobProfiles: {
          orderBy: [{ jobUrl: { addedAt: "asc" } }, { id: "asc" }],
          include: {
            jobUrl: {
              select: { company: true, role: true, platform: true, jobPlatformLink: true, addedAt: true },
            },
          },
        },
      },
    }),
    prisma.resumeStyle.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, driveFileId: true, updatedAt: true },
    }),
    prisma.coverLetterStyle.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, driveFileId: true, updatedAt: true },
    }),
    prisma.profile.findMany({
      where: { deletedStatus: false },
      orderBy: { name: "asc" },
      select: { id: true, name: true, enabled: true, resumeStyleId: true, coverLetterStyleId: true },
    }),
  ]);
  if (!profile || profile.deletedStatus) redirect("/admin/profiles");

  function historyDate(value: Date) {
    return new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/New_York",
    }).format(value);
  }

  function historyDateKey(value: Date) {
    return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(value);
  }

  const jobs: BidJob[] = asWorkHistory(profile.workHistory).map((job) => ({
    role: job.role,
    company: job.company,
    location: job.location,
    startDate: job.startDate,
    endDate: job.endDate,
    prompt: job.prompt,
  }));

  const history: BidHistoryItem[] = [...profile.jobProfiles]
    .sort((left, right) => left.jobUrl.addedAt.getTime() - right.jobUrl.addedAt.getTime() || left.id.localeCompare(right.id))
    .map((bid) => ({
      id: bid.id,
      seekedDate: historyDate(bid.jobUrl.addedAt),
      seekedIsoDate: historyDateKey(bid.jobUrl.addedAt),
      submittedDate: bid.bidStatus === "pending" ? "" : historyDate(bid.bidDate),
      submittedIsoDate: bid.bidStatus === "pending" ? "" : historyDateKey(bid.bidDate),
      company: bid.jobUrl.company,
      role: bid.jobUrl.role,
      jobLink: platformJobLink(bid.jobUrl),
      status: normalizeBidStatus(bid.bidStatus),
      resumeLink: bid.resumeJson.trim() ? `/api/admin/bids/${bid.id}/resume` : "",
      coverLetterLink: bid.coverLetterJson.trim() ? `/api/admin/bids/${bid.id}/cover-letter` : "",
      resumePdfLink: bid.resumePdfLink,
      cost: bid.cost,
    }));

  const styleOptions: ResumeStyleOption[] = styles.map((style) => ({
    id: style.id,
    name: style.name,
    hasFile: style.driveFileId !== "",
    updatedAt: style.updatedAt.toISOString(),
    profiles: styleProfiles
      .filter((item) => item.resumeStyleId === style.id)
      .map((item) => ({ id: item.id, name: item.name, enabled: item.enabled })),
  }));
  const coverLetterStyleOptions: ResumeStyleOption[] = coverLetterStyles.map((style) => ({
    id: style.id,
    name: style.name,
    hasFile: style.driveFileId !== "",
    updatedAt: style.updatedAt.toISOString(),
    profiles: styleProfiles
      .filter((item) => item.coverLetterStyleId === style.id)
      .map((item) => ({ id: item.id, name: item.name, enabled: item.enabled })),
  }));

  return (
    <ProfileBid
      today={newYorkDateKey()}
      styles={styleOptions}
      coverLetterStyles={coverLetterStyleOptions}
      profile={{
        id: profile.id,
        name: profile.name,
        city: profile.city,
        state: profile.state,
        zipcode: profile.zipcode,
        email: profile.email,
        phone: profile.phone,
        linkedinUrl: profile.linkedinUrl,
        resumeStyleId: profile.resumeStyle?.id ?? null,
        resumeStyleName: profile.resumeStyle?.name ?? null,
        coverLetterStyleId: profile.coverLetterStyle?.id ?? null,
        coverLetterStyleName: profile.coverLetterStyle?.name ?? null,
        summaryPrompt: profile.summaryPrompt,
        includeSummary: profile.includeSummary,
        techSkillPrompt: profile.techSkillPrompt,
        includeTechSkills: profile.includeTechSkills,
        pendingSeekLimit: profile.pendingSeekLimit,
        pendingCount: history.filter((item) => item.status === "pending").length,
        jobs,
        history,
      }}
    />
  );
}
