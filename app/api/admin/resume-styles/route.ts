import {
  deleteResumeStylePdf,
  DriveActionError,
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

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const parsed = await readResumeStyleRequest(request, true);
  if (parsed.error || !parsed.bytes) {
    return NextResponse.json({ error: parsed.error || "Choose a PDF file." }, { status: 400 });
  }

  const existing = await prisma.resumeStyle.findMany({ select: { name: true } });
  if (existing.some((style) => style.name.toLowerCase() === parsed.name.toLowerCase())) {
    return NextResponse.json({ error: "That style already exists." }, { status: 409 });
  }

  let uploaded: { fileId: string; link: string; connectionId: string } | null = null;
  try {
    uploaded = await uploadResumeStylePdf(auth, resumeStylePdfName(parsed.name), parsed.bytes);
    const style = await prisma.resumeStyle.create({
      data: {
        name: parsed.name,
        previewPdf: uploaded.link,
        driveFileId: uploaded.fileId,
        googleConnectionId: uploaded.connectionId,
      },
    });
    return NextResponse.json({ style: resumeStyleJson(style) });
  } catch (error) {
    if (uploaded) {
      await deleteResumeStylePdf(uploaded.connectionId, uploaded.fileId).catch(() => undefined);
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
