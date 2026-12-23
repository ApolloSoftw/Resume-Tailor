import { ActivityHistory, type ActivityRow } from "@/admin/ActivityHistory";
import { AnalyzeRange } from "@/admin/AnalyzeRange";
import { BidStatusChart, type ProfileBidCounts } from "@/admin/BidStatusChart";
import { UserStatusTable, type UserStatusRow } from "@/admin/UserStatusTable";
import { HISTORY_LIMIT } from "@/lib/activity";
import { asPermissions } from "@/lib/account-permissions";
import { countBidStatuses } from "@/lib/bid-status";
import {
  isNewYorkDateKey,
  newYorkDateKey,
  newYorkDateKeyLabel,
  newYorkMonthStart,
  newYorkRangeBounds,
} from "@/lib/new-york-day";
import { prisma } from "@/lib/prisma";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string | string[]; end?: string | string[] }>;
}) {
  const params = await searchParams;
  const today = newYorkDateKey();
  const requestedStart = firstParam(params.start);
  const requestedEnd = firstParam(params.end);
  let startKey = isNewYorkDateKey(requestedStart) ? requestedStart : newYorkMonthStart();
  let endKey = isNewYorkDateKey(requestedEnd) ? requestedEnd : today;
  if (startKey > endKey) {
    const swap = startKey;
    startKey = endKey;
    endKey = swap;
  }
  const { start, end } = newYorkRangeBounds(startKey, endKey);
  const bidInRange = { bidDate: { gte: start, lt: end } };

  const [profiles, accounts, gathered, activities] = await Promise.all([
    prisma.profile.findMany({
      where: { deletedStatus: false, enabled: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        jobProfiles: { where: bidInRange, select: { bidStatus: true, cost: true } },
      },
    }),
    prisma.account.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        permission: true,
        profiles: {
          orderBy: { profile: { name: "asc" } },
          select: {
            profile: {
              select: {
                id: true,
                name: true,
                deletedStatus: true,
                enabled: true,
                jobProfiles: { where: bidInRange, select: { bidStatus: true, cost: true } },
              },
            },
          },
        },
      },
    }),
    prisma.jobUrl.groupBy({
      by: ["finderId"],
      where: { addedAt: { gte: start, lt: end } },
      _count: { _all: true },
    }),
    prisma.activity.findMany({
      where: { action: { not: "Bid pending" }, at: { gte: start, lt: end } },
      orderBy: [{ at: "desc" }, { id: "desc" }],
      take: HISTORY_LIMIT,
      select: { id: true, at: true, actorName: true, action: true, detail: true },
    }),
  ]);

  const gatheredByUser = new Map(gathered.map((row) => [row.finderId, row._count._all]));
  const profileRows: ProfileBidCounts[] = profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    ...countBidStatuses(profile.jobProfiles.map((bid) => bid.bidStatus)),
    cost: roundCost(profile.jobProfiles.reduce((sum, bid) => sum + bid.cost, 0)),
  }));
  const userRows: UserStatusRow[] = accounts.flatMap((account) => {
    const roles = workRoles(account.permission);
    if (roles.length === 0) return [];
    const held = account.profiles
      .map((hold) => hold.profile)
      .filter((profile) => !profile.deletedStatus && profile.enabled);
    const heldBids = held.flatMap((profile) => profile.jobProfiles);
    return [
      {
        id: account.id,
        name: account.name || "Unnamed user",
        roles: roles.join(", "),
        profiles: held.map((profile) => profile.name).join(", ") || "—",
        gathered: gatheredByUser.get(account.id) ?? 0,
        ...countBidStatuses(heldBids.map((bid) => bid.bidStatus)),
        cost: roundCost(heldBids.reduce((sum, bid) => sum + bid.cost, 0)),
      },
    ];
  });
  const history: ActivityRow[] = activities.map((activity) => ({
    id: activity.id,
    when: formatWhen(activity.at),
    who: activity.actorName,
    action: activity.action,
    detail: activity.detail,
  }));
  const rangeLabel = `${newYorkDateKeyLabel(startKey)} through ${newYorkDateKeyLabel(endKey)}`;

  return (
    <section>
      <h1 className="font-serif text-4xl tracking-tight">Dashboard</h1>
      <p className="mt-3 text-lg text-[#6d7b8a]">
        Job gather and bid user status, and the bid status of each profile, from {rangeLabel}.
      </p>
      <AnalyzeRange start={startKey} end={endKey} path="/admin/dashboard" />
      <UserStatusTable rows={userRows} />
      <BidStatusChart profiles={profileRows} />
      <ActivityHistory key={`${startKey}:${endKey}`} rows={history} rangeLabel={rangeLabel} />
    </section>
  );
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? (value[0] ?? "") : (value ?? "");
}

function workRoles(permission: unknown) {
  const roles: string[] = [];
  for (const permissionName of asPermissions(permission)) {
    if (permissionName === "job gather") roles.push("Job gather");
    if (permissionName === "bid") roles.push("Bid");
  }
  return roles;
}

function roundCost(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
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
