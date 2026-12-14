export const PORTAL_ROLES = ["ADMIN", "JOB_GATHER", "BID"] as const;

export type PortalRole = (typeof PORTAL_ROLES)[number];

export const PORTALS: Record<
  string,
  {
    key: "admin" | "jobgather" | "bid";
    path: string;
    loginPath: string;
    homePath: string;
    role: PortalRole;
    title: string;
    subtitle: string;
    accent: string;
    accentSoft: string;
  }
> = {
  admin: {
    key: "admin",
    path: "/admin",
    loginPath: "/admin/login",
    homePath: "/admin",
    role: "ADMIN",
    title: "Admin",
    subtitle: "Manage users, permissions, and system settings.",
    accent: "#c9a227",
    accentSoft: "rgba(201, 162, 39, 0.16)",
  },
  jobgather: {
    key: "jobgather",
    path: "/jobgather",
    loginPath: "/jobgather/login",
    homePath: "/jobgather",
    role: "JOB_GATHER",
    title: "Job Gather",
    subtitle: "Collect and organize roles for resume tailoring.",
    accent: "#2bb8a3",
    accentSoft: "rgba(43, 184, 163, 0.16)",
  },
  bid: {
    key: "bid",
    path: "/bid",
    loginPath: "/bid/login",
    homePath: "/bid",
    role: "BID",
    title: "Bid",
    subtitle: "Track opportunities and submit tailored bids.",
    accent: "#e07a3d",
    accentSoft: "rgba(224, 122, 61, 0.16)",
  },
};

export function portalFromPathname(pathname: string) {
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    return PORTALS.admin;
  }
  if (pathname === "/jobgather" || pathname.startsWith("/jobgather/")) {
    return PORTALS.jobgather;
  }
  if (pathname === "/bid" || pathname.startsWith("/bid/")) {
    return PORTALS.bid;
  }
  return null;
}
