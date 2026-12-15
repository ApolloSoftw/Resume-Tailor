import { parseResumeStyleInput } from "@/lib/resume-style";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as { name?: unknown; previewPdf?: unknown };
  const parsed = parseResumeStyleInput(body);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const existing = await prisma.resumeStyle.findMany({ select: { name: true } });
  const duplicate = existing.some((style) => style.name.toLowerCase() === parsed.name.toLowerCase());
  if (duplicate) {
    return NextResponse.json({ error: "That style already exists." }, { status: 409 });
  }

  try {
    const style = await prisma.resumeStyle.create({
      data: { name: parsed.name, previewPdf: parsed.previewPdf },
    });
    return NextResponse.json({
      style: { id: style.id, name: style.name, previewPdf: style.previewPdf },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That style already exists." }, { status: 409 });
    }
    throw error;
  }
}
