import { ActivityHistory, type ActivityRow } from "@/admin/ActivityHistory";
import { BidStatusChart, type ProfileBidCounts } from "@/admin/BidStatusChart";
import { HISTORY_LIMIT } from "@/lib/activity";
import { countBidStatuses } from "@/lib/bid-status";
import { newYorkDateLabel, newYorkDayBounds } from "@/lib/new-york-day";
import { prisma } from "@/lib/prisma";

export default async function DashboardPage() {
  const { start, end } = newYorkDayBounds();
  const [profiles, activities] = await Promise.all([
    prisma.profile.findMany({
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
    }),
    prisma.activity.findMany({
      where: { action: { not: "Bid pending" } },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: HISTORY_LIMIT,
      select: { id: true, at: true, actorName: true, action: true, detail: true },
    }),
  ]);

  const rows: ProfileBidCounts[] = profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    ...countBidStatuses(profile.jobProfiles.map((bid) => bid.bidStatus)),
  }));
  const history: ActivityRow[] = activities.map((activity) => ({
    id: activity.id,
    when: formatWhen(activity.at),
    who: activity.actorName,
    action: activity.action,
    detail: activity.detail,
  }));

  return (
    <section>
      <h1 className="font-serif text-5xl tracking-tight">Dashboard</h1>
      <p className="mt-3 text-lg text-[#6d7b8a]">
        Bid status for each profile today, {newYorkDateLabel()}.
      </p>
      <BidStatusChart profiles={rows} />
      <ActivityHistory rows={history} />
    </section>
  );
}

function formatWhen(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/New_York",
  }).format(value);
}
