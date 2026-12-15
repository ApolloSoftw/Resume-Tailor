import { SignJWT, jwtVerify } from "jose";
import { cookies, headers } from "next/headers";
import type { PortalRole } from "./portals";

const COOKIE_NAME = "apollo_session";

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

export async function createSession(user: SessionUser) {
  const token = await new SignJWT(user)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret());

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
  return token;
}

async function readSessionToken() {
  const cookieStore = await cookies();
  const fromCookie = cookieStore.get(COOKIE_NAME)?.value;
  if (fromCookie) return fromCookie;
  const headerStore = await headers();
  const header = headerStore.get("authorization") ?? "";
  return /^Bearer\s+(\S+)/i.exec(header)?.[1] ?? "";
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSession(): Promise<SessionUser | null> {
  const token = await readSessionToken();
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
