import { createSession } from "@/lib/auth";
import { PORTAL_ROLES, type PortalRole } from "@/lib/portals";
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
    return NextResponse.json({ error: "Invalid email or password." }, { status: 401 });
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

  await createSession({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
  });

  return NextResponse.json({ ok: true });
}
