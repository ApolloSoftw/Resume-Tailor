import {
  deleteResumeStylePdf,
  DriveActionError,
  renameResumeStylePdf,
  uploadResumeStylePdf,
} from "@/lib/google-resume-style";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import {
  readResumeStyleRequest,
  resumeStyleJson,
  resumeStylePdfName,
} from "@/lib/resume-style";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const parsed = await readResumeStyleRequest(request, false);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const current = await prisma.resumeStyle.findUnique({ where: { id } });
  if (!current) {
    return NextResponse.json({ error: "That style was not found." }, { status: 404 });
  }

  const existing = await prisma.resumeStyle.findMany({ select: { id: true, name: true } });
  if (
    existing.some((style) => style.id !== id && style.name.toLowerCase() === parsed.name.toLowerCase())
  ) {
    return NextResponse.json({ error: "That style already exists." }, { status: 409 });
  }

  let uploaded: { fileId: string; link: string; connectionId: string } | null = null;
  try {
    if (parsed.bytes) {
      uploaded = await uploadResumeStylePdf(auth, resumeStylePdfName(parsed.name), parsed.bytes);
    } else if (current.driveFileId) {
      await renameResumeStylePdf(
        current.googleConnectionId,
        current.driveFileId,
        resumeStylePdfName(parsed.name),
      ).catch(() => undefined);
    }

    const style = await prisma.resumeStyle.update({
      where: { id },
      data: uploaded
        ? {
            name: parsed.name,
            previewPdf: uploaded.link,
            driveFileId: uploaded.fileId,
            googleConnectionId: uploaded.connectionId,
          }
        : { name: parsed.name },
    });

    if (uploaded && current.driveFileId && current.driveFileId !== uploaded.fileId) {
      await deleteResumeStylePdf(current.googleConnectionId, current.driveFileId).catch(() => undefined);
    }

    return NextResponse.json({ style: resumeStyleJson(style) });
  } catch (error) {
    if (uploaded) {
      await deleteResumeStylePdf(uploaded.connectionId, uploaded.fileId).catch(() => undefined);
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That style was not found." }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That style already exists." }, { status: 409 });
    }
    if (error instanceof DriveActionError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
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
  const current = await prisma.resumeStyle.findUnique({ where: { id } });
  if (!current) {
    return NextResponse.json({ error: "That style was not found." }, { status: 404 });
  }

  try {
    await prisma.resumeStyle.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That style was not found." }, { status: 404 });
    }
    throw error;
  }

  await deleteResumeStylePdf(current.googleConnectionId, current.driveFileId).catch(() => undefined);
  return NextResponse.json({ ok: true });
}
