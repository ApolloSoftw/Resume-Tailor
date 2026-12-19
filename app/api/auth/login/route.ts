import { recordActivity } from "@/lib/activity";
import { asPermissions, permissionRoles } from "@/lib/account-permissions";
import { createSession } from "@/lib/auth";
import { PORTAL_ROLES, PORTALS, type PortalRole } from "@/lib/portals";
import { prisma } from "@/lib/prisma";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    email?: string;
    password?: string;
    role?: string;
  };

  const email = body.email?.trim().toLowerCase();
  const password = body.password ?? "";
  const role = body.role as PortalRole | undefined;

  if (!email || !password || !role || !PORTAL_ROLES.includes(role)) {
    return NextResponse.json({ error: "Email, password, and role are required." }, { status: 400 });
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    const account = await prisma.account.findUnique({ where: { email } });
    const roles = account ? permissionRoles(asPermissions(account.permission)) : [];
    if (!account || account.password !== password) {
      return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
    }
    if (!account.approved) {
      return NextResponse.json({ error: "This account is not approved." }, { status: 403 });
    }
    if (!roles.includes(role)) {
      return NextResponse.json(
        { error: `This account cannot access the ${role.toLowerCase().replace("_", " ")} portal.` },
        { status: 403 },
      );
    }
    const token = await createSession(
      {
        id: account.id,
        email: account.email,
        name: account.name || account.email,
        role,
      },
      { persistCookie: request.headers.get("x-apollo-client") !== "extension" },
    );
    await recordActivity({
      actorId: account.id,
      actorName: account.name || account.email,
      action: "Signed in",
      detail: portalTitle(role),
    });
    return NextResponse.json(sessionResponse(request, token));
  }

  const passwordOk = await bcrypt.compare(password, user.passwordHash);
  if (!passwordOk) {
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
  }

  if (user.role !== role) {
    return NextResponse.json(
      { error: `This account cannot access the ${role.toLowerCase().replace("_", " ")} portal.` },
      { status: 403 },
    );
  }

  const token = await createSession(
    {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    },
    { persistCookie: request.headers.get("x-apollo-client") !== "extension" },
  );
  await recordActivity({
    actorId: user.id,
    actorName: user.name,
    action: "Signed in",
    detail: portalTitle(user.role),
  });

  return NextResponse.json(sessionResponse(request, token));
}

function portalTitle(role: PortalRole) {
  return Object.values(PORTALS).find((portal) => portal.role === role)?.title ?? role;
}

function sessionResponse(request: Request, token: string) {
  if (request.headers.get("x-apollo-client") === "extension") {
    return { ok: true, token };
  }
  return { ok: true };
}

