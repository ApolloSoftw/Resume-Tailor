import { asPermissions } from "@/lib/account-permissions";

export function isAdminPermission(value: unknown) {
  return asPermissions(value).includes("admin");
}

export function canHoldProfiles(value: unknown) {
  return asPermissions(value).length > 0;
}

export function profileHeldByAccount(
  profile: {
    deletedStatus: boolean;
    accountHold: { accountId?: string; account: { permission: unknown } } | null;
  },
  accountId?: string,
) {
  const hold = profile.accountHold;
  if (profile.deletedStatus || !hold || !canHoldProfiles(hold.account.permission)) return false;
  if (accountId && hold.accountId !== accountId) return false;
  return true;
}
