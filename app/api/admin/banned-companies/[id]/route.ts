import { companyNameKey } from "@/lib/banned-companies";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

function cleanName(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 200) : "";
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { name?: unknown };
  const name = cleanName(body.name);
  if (!name) {
    return NextResponse.json({ error: "Enter a company name." }, { status: 400 });
  }

  const existing = await prisma.bannedCompany.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    return NextResponse.json({ error: "That banned company was not found." }, { status: 404 });
  }

  try {
    const company = await prisma.bannedCompany.update({
      where: { id },
      data: { name, nameKey: companyNameKey(name) },
      select: { id: true, name: true },
    });
    return NextResponse.json({ company });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That company is already banned." }, { status: 409 });
    }
    throw error;
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const existing = await prisma.bannedCompany.findUnique({ where: { id }, select: { id: true } });
  if (!existing) {
    return NextResponse.json({ error: "That banned company was not found." }, { status: 404 });
  }
  await prisma.bannedCompany.delete({ where: { id } });
  return NextResponse.json({ ok: true });
}
