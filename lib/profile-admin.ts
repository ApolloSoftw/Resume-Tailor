import { asPermissions } from "@/lib/account-permissions";

export function isAdminPermission(value: unknown) {
  return asPermissions(value).includes("admin");
}

export function canHoldProfiles(value: unknown) {
  return asPermissions(value).length > 0;
}

export type ProfileHold = {
  accountId: string;
  createdAt: Date;
  account: { permission: unknown };
};

export const profileHoldInclude = {
  accountHolds: {
    orderBy: { createdAt: "asc" as const },
    select: {
      accountId: true,
      createdAt: true,
      account: { select: { permission: true } },
    },
  },
};

export function capableHolds<T extends { createdAt: Date; account: { permission: unknown } }>(holds: T[]) {
  return holds
    .filter((hold) => canHoldProfiles(hold.account.permission))
    .sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
}

export function profileHeldByAccount(
  profile: {
    deletedStatus: boolean;
    accountHolds: { accountId: string; account: { permission: unknown } }[];
  },
  accountId?: string,
) {
  if (profile.deletedStatus) return false;
  const holds = profile.accountHolds.filter((hold) => canHoldProfiles(hold.account.permission));
  if (holds.length === 0) return false;
  if (accountId && !holds.some((hold) => hold.accountId === accountId)) return false;
  return true;
}
