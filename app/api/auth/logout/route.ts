import { clearSession } from "@/lib/auth";
import { portalFromPathname, PORTAL_ROLES, type PortalRole } from "@/lib/portals";
import { NextResponse } from "next/server";

function roleFromRequest(request: Request, bodyRole: unknown): PortalRole | null {
  if (typeof bodyRole === "string" && PORTAL_ROLES.includes(bodyRole as PortalRole)) {
    return bodyRole as PortalRole;
  }
  const headerRole = request.headers.get("x-apollo-portal") ?? "";
  if (PORTAL_ROLES.includes(headerRole as PortalRole)) {
    return headerRole as PortalRole;
  }
  const referer = request.headers.get("referer");
  if (!referer) return null;
  try {
    const portal = portalFromPathname(new URL(referer).pathname);
    return portal?.role ?? null;
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  const authorization = request.headers.get("authorization") ?? "";
  const extensionClient = request.headers.get("x-apollo-client") === "extension";
  if (extensionClient || /^Bearer\s+\S+/i.test(authorization)) {
    return NextResponse.json({ ok: true });
  }

  const body = (await request.json().catch(() => ({}))) as { role?: unknown };
  const role = roleFromRequest(request, body.role);
  if (role) await clearSession(role);
  return NextResponse.json({ ok: true });
}
