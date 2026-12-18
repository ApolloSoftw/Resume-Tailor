import { asPermissions } from "@/lib/account-permissions";

export function isAdminPermission(value: unknown) {
  return asPermissions(value).includes("admin");
}

export function profileHeldByAdmin(profile: {
  deletedStatus: boolean;
  accountHold: { account: { permission: unknown } } | null;
}) {
  return !profile.deletedStatus && isAdminPermission(profile.accountHold?.account.permission);
}
