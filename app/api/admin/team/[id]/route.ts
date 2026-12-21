import { recordActivity } from "@/lib/activity";
import { memberInput, memberSelect, presentMember } from "@/lib/team-member";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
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

  const current = await prisma.account.findUnique({ where: { id }, select: { approved: true, name: true, email: true } });
  try {
    const account = await prisma.account.update({
      where: { id },
      data: member,
      select: memberSelect,
    });
    if (current && current.approved !== account.approved) {
      await recordActivity({
        actorId: auth.id,
        actorName: auth.name,
        action: account.approved ? "Approved account" : "Removed approval",
        detail: account.name || account.email,
      });
    }
    return NextResponse.json({ member: presentMember(account) });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That team member was not found." }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email is already used." }, { status: 409 });
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  try {
    await prisma.apiKey.deleteMany({ where: { accountId: id } });
    await prisma.account.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That team member was not found." }, { status: 404 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
