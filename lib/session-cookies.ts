import type { PortalRole } from "./portals";

export const LEGACY_SESSION_COOKIE = "apollo_session";

export const SESSION_COOKIES: Record<PortalRole, string> = {
  ADMIN: "apollo_session_admin",
  JOB_GATHER: "apollo_session_job_gather",
  BID: "apollo_session_bid",
};

export function sessionCookieName(role: PortalRole) {
  return SESSION_COOKIES[role];
}
