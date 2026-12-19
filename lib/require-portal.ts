import { getSession, type SessionUser } from "@/lib/auth";
import type { PortalRole } from "@/lib/portals";
import { NextResponse } from "next/server";

export async function requirePortal(
  role: PortalRole,
): Promise<SessionUser | NextResponse> {
  const session = await getSession(role);
  if (!session || session.role !== role) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  return session;
}
