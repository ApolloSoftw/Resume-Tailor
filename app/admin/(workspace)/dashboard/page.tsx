import { ActivityHistory, type ActivityRow } from "@/admin/ActivityHistory";
import { BidStatusChart, type ProfileBidCounts } from "@/admin/BidStatusChart";
import { ProfileBidTable } from "@/admin/ProfileBidTable";
import { UserStatusTable, type UserStatusRow } from "@/admin/UserStatusTable";
import { HISTORY_LIMIT } from "@/lib/activity";
import { asPermissions } from "@/lib/account-permissions";
import { countBidStatuses } from "@/lib/bid-status";
import { prisma } from "@/lib/prisma";

export default async function DashboardPage() {
  const [profiles, accounts, gathered, activities] = await Promise.all([
    prisma.profile.findMany({
      where: { deletedStatus: false, enabled: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        jobProfiles: { select: { bidStatus: true } },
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
                jobProfiles: { select: { bidStatus: true } },
              },
            },
          },
        },
      },
    }),
    prisma.jobUrl.groupBy({
      by: ["finderId"],
      _count: { _all: true },
    }),
    prisma.activity.findMany({
      where: { action: { not: "Bid pending" } },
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
  }));
  const userRows: UserStatusRow[] = accounts.flatMap((account) => {
    const roles = workRoles(account.permission);
    if (roles.length === 0) return [];
    const held = account.profiles
      .map((hold) => hold.profile)
      .filter((profile) => !profile.deletedStatus && profile.enabled);
    const bids = held.flatMap((profile) => profile.jobProfiles.map((bid) => bid.bidStatus));
    return [
      {
        id: account.id,
        name: account.name || "Unnamed user",
        roles: roles.join(", "),
        profiles: held.map((profile) => profile.name).join(", ") || "—",
        gathered: gatheredByUser.get(account.id) ?? 0,
        ...countBidStatuses(bids),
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

  return (
    <section>
      <h1 className="font-serif text-4xl tracking-tight">Dashboard</h1>
      <p className="mt-3 text-lg text-[#6d7b8a]">
        Job gather and bid user status, and the current bid status of each profile.
      </p>
      <UserStatusTable rows={userRows} />
      <ProfileBidTable profiles={profileRows} />
      <BidStatusChart profiles={profileRows} />
      <ActivityHistory rows={history} />
    </section>
  );
}

function workRoles(permission: unknown) {
  const roles: string[] = [];
  for (const permissionName of asPermissions(permission)) {
    if (permissionName === "job gather") roles.push("Job gather");
    if (permissionName === "bid") roles.push("Bid");
  }
  return roles;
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
