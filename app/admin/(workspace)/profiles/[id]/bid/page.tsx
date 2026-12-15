import { ProfileBid, type BidHistoryItem, type BidJob } from "@/admin/ProfileBid";
import { asWorkHistory } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { redirect } from "next/navigation";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const profile = await prisma.profile.findUnique({
    where: { id },
    include: {
      techSkill: { select: { name: true, basicPrompt: true } },
      jobProfiles: {
        orderBy: { bidDate: "desc" },
        include: { jobUrl: { select: { company: true, role: true } } },
      },
    },
  });
  if (!profile || profile.deletedStatus) redirect("/admin/profiles");

  const jobs: BidJob[] = asWorkHistory(profile.workHistory).map((job) => ({
    role: job.role,
    company: job.company,
    location: job.location,
    startDate: job.startDate,
    endDate: job.endDate,
    prompt: job.prompt,
  }));

  const history: BidHistoryItem[] = profile.jobProfiles.map((bid) => ({
    id: bid.id,
    date: new Intl.DateTimeFormat("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      timeZone: "America/New_York",
    }).format(bid.bidDate),
    isoDate: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(bid.bidDate),
    company: bid.jobUrl.company,
    role: bid.jobUrl.role,
    status: bid.bidStatus,
    resumeLink: bid.resumeLink,
  }));

  return (
    <ProfileBid
      profile={{
        id: profile.id,
        name: profile.name,
        city: profile.city,
        state: profile.state,
        email: profile.email,
        phone: profile.phone,
        linkedinUrl: profile.linkedinUrl,
        techSkillName: profile.techSkill?.name ?? null,
        basicPrompt: profile.techSkill?.basicPrompt ?? "",
        summaryPrompt: profile.summaryPrompt,
        jobs,
        history,
      }}
    />
  );
}
