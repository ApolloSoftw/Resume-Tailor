import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { portalFromPathname, type PortalRole } from "@/lib/portals";
import { LEGACY_SESSION_COOKIE, sessionCookieName } from "@/lib/session-cookies";

function secret() {
  return new TextEncoder().encode(process.env.AUTH_SECRET || "apollo-resume-dev-secret-change-in-production");
}

function sessionToken(request: NextRequest, role: PortalRole) {
  const named = request.cookies.get(sessionCookieName(role))?.value;
  if (named) return named;
  return request.cookies.get(LEGACY_SESSION_COOKIE)?.value;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const portal = portalFromPathname(pathname);
  if (!portal) return NextResponse.next();

  const isLogin = pathname === portal.loginPath;
  const token = sessionToken(request, portal.role);

  let role: string | null = null;
  if (token) {
    try {
      const { payload } = await jwtVerify(token, secret());
      role = typeof payload.role === "string" ? payload.role : null;
    } catch {
      role = null;
    }
  }

  if (isLogin) {
    if (role === portal.role) {
      return NextResponse.redirect(new URL(portal.homePath, request.url));
    }
    return NextResponse.next();
  }

  if (role !== portal.role) {
    return NextResponse.redirect(new URL(portal.loginPath, request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/admin", "/jobgather/:path*", "/jobgather", "/bid/:path*", "/bid"],
};
