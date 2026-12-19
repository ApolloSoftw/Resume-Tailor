import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import type { PortalRole } from "./portals";
import { LEGACY_SESSION_COOKIE, sessionCookieName } from "./session-cookies";

const SESSION_TTL = "7d";
const SESSION_MAX_AGE = 60 * 60 * 24 * 7;

export type SessionUser = {
  id: string;
  email: string;
  name: string;
  role: PortalRole;
};

function getSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is not set");
  }
  return new TextEncoder().encode(secret);
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_MAX_AGE,
  };
}

async function readSession(token: string): Promise<SessionUser | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, getSecret());
    const { id, email, name, role } = payload as SessionUser;
    if (!id || !email || !name || !role) return null;
    return { id, email, name, role };
  } catch {
    return null;
  }
}

async function clearLegacyCookie(role: PortalRole) {
  const cookieStore = await cookies();
  const legacy = cookieStore.get(LEGACY_SESSION_COOKIE)?.value ?? "";
  const session = await readSession(legacy);
  if (session?.role === role) {
    cookieStore.delete(LEGACY_SESSION_COOKIE);
  }
}

export async function createSession(
  user: SessionUser,
  options?: { persistCookie?: boolean },
) {
  const token = await new SignJWT(user)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(SESSION_TTL)
    .sign(getSecret());

  if (options?.persistCookie === false) {
    return token;
  }

  const cookieStore = await cookies();
  cookieStore.set(sessionCookieName(user.role), token, cookieOptions());
  await clearLegacyCookie(user.role);
  return token;
}

async function readBearerToken() {
  const headerStore = await headers();
  const header = headerStore.get("authorization") ?? "";
  return /^Bearer\s+(\S+)/i.exec(header)?.[1] ?? "";
}

async function readCookieToken(role: PortalRole) {
  const cookieStore = await cookies();
  const named = cookieStore.get(sessionCookieName(role))?.value;
  if (named) return named;
  return cookieStore.get(LEGACY_SESSION_COOKIE)?.value ?? "";
}

export async function clearSession(role: PortalRole) {
  const cookieStore = await cookies();
  cookieStore.delete(sessionCookieName(role));
  await clearLegacyCookie(role);
}

export async function getSession(role: PortalRole): Promise<SessionUser | null> {
  const bearer = await readBearerToken();
  if (bearer) return readSession(bearer);
  return readSession(await readCookieToken(role));
}
