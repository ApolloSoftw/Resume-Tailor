import { parseResumeStyleInput } from "@/lib/resume-style";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as { name?: unknown; previewPdf?: unknown };
  const parsed = parseResumeStyleInput(body);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const existing = await prisma.resumeStyle.findMany({ select: { id: true, name: true } });
  const duplicate = existing.some(
    (style) => style.id !== id && style.name.toLowerCase() === parsed.name.toLowerCase(),
  );
  if (duplicate) {
    return NextResponse.json({ error: "That style already exists." }, { status: 409 });
  }

  try {
    const style = await prisma.resumeStyle.update({
      where: { id },
      data: { name: parsed.name, previewPdf: parsed.previewPdf },
    });
    return NextResponse.json({
      style: { id: style.id, name: style.name, previewPdf: style.previewPdf },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That style was not found." }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That style already exists." }, { status: 409 });
    }
    throw error;
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  try {
    await prisma.resumeStyle.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That style was not found." }, { status: 404 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
