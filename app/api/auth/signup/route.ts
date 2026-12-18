import { recordActivity } from "@/lib/activity";
import { prisma } from "@/lib/prisma";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const body = (await request.json()) as {
    name?: string;
    email?: string;
    password?: string;
  };
  const name = body.name?.trim().slice(0, 120) ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  if (!name || !email || !email.includes("@") || password.length < 6) {
    return NextResponse.json(
      { error: "Enter your full name, email, and a password of at least 6 characters." },
      { status: 400 },
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { email }, select: { id: true } });
  if (existingUser) {
    return NextResponse.json({ error: "That email is already used." }, { status: 409 });
  }

  try {
    const account = await prisma.account.create({
      data: {
        name,
        email,
        password,
        approved: false,
        permission: [],
      },
      select: { id: true, name: true, email: true },
    });
    await recordActivity({
      actorId: account.id,
      actorName: account.name || account.email,
      action: "Signed up",
      detail: account.email,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email is already used." }, { status: 409 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
