import type { PortalRole } from "@/lib/portals";

export const ACCOUNT_PERMISSIONS = ["admin", "job gather", "bid"] as const;

export type AccountPermission = (typeof ACCOUNT_PERMISSIONS)[number];

export function asPermissions(value: unknown): AccountPermission[] {
  const source = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
  const next: AccountPermission[] = [];
  for (const item of source) {
    const permission = String(item).trim().toLowerCase().replace(/[\s_-]+/g, " ");
    if (!ACCOUNT_PERMISSIONS.includes(permission as AccountPermission)) continue;
    if (!next.includes(permission as AccountPermission)) next.push(permission as AccountPermission);
  }
  return next;
}

export function permissionRoles(permissions: readonly string[]): PortalRole[] {
  const roles: PortalRole[] = [];
  for (const permission of asPermissions(permissions)) {
    const role =
      permission === "admin" ? "ADMIN" : permission === "job gather" ? "JOB_GATHER" : "BID";
    if (!roles.includes(role)) roles.push(role);
  }
  return roles;
}
