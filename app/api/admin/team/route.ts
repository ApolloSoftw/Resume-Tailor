import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { memberInput, memberSelect, presentMember } from "@/lib/team-member";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as {
    name?: string;
    email?: string;
    password?: string;
    approved?: boolean;
  };
  const member = memberInput(body);
  if (!member) {
    return NextResponse.json({ error: "Name, email, and password are required." }, { status: 400 });
  }

  try {
    const account = await prisma.account.create({
      data: { ...member, permission: [] },
      select: memberSelect,
    });
    return NextResponse.json({ member: presentMember(account) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email is already used." }, { status: 409 });
    }
    throw error;
  }
}
