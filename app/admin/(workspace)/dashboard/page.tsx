import { BidStatusChart, type ProfileBidCounts } from "@/admin/BidStatusChart";
import { countBidStatuses } from "@/lib/bid-status";
import { newYorkDateLabel, newYorkDayBounds } from "@/lib/new-york-day";
import { prisma } from "@/lib/prisma";

export default async function DashboardPage() {
  const { start, end } = newYorkDayBounds();
  const profiles = await prisma.profile.findMany({
    where: { deletedStatus: false, enabled: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      jobProfiles: {
        where: { bidDate: { gte: start, lt: end } },
        select: { bidStatus: true },
      },
    },
  });
  const rows: ProfileBidCounts[] = profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    ...countBidStatuses(profile.jobProfiles.map((bid) => bid.bidStatus)),
  }));

  return (
    <section>
      <h1 className="font-serif text-5xl tracking-tight">Dashboard</h1>
      <p className="mt-3 text-lg text-[#6d7b8a]">
        Bid status for each profile today, {newYorkDateLabel()}.
      </p>
      <BidStatusChart profiles={rows} />
    </section>
  );
}
