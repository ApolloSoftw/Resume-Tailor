import { jwtVerify } from "jose";
import { NextResponse, type NextRequest } from "next/server";
import { portalFromPathname } from "@/lib/portals";

const COOKIE_NAME = "apollo_session";

function secret() {
  return new TextEncoder().encode(process.env.AUTH_SECRET || "apollo-resume-dev-secret-change-in-production");
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const portal = portalFromPathname(pathname);
  if (!portal) return NextResponse.next();

  const isLogin = pathname === portal.loginPath;
  const token = request.cookies.get(COOKIE_NAME)?.value;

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
