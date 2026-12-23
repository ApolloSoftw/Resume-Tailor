import {
  deleteResumeStylePdf,
  downloadResumeStylePdf,
  DriveActionError,
  renameResumeStylePdf,
  uploadCoverLetterStylePdf,
  uploadResumeStylePdf,
} from "@/lib/google-resume-style";
import { analyzeStylePdf } from "@/lib/pdf-style/analyze";
import { styleReport } from "@/lib/pdf-style/report";
import { prisma } from "@/lib/prisma";
import { styleConfigData } from "@/lib/style-config";
import { renderPdfFirstPage } from "@/lib/resume-style-preview";
import {
  coverLetterStylePdfName,
  readResumeStyleRequest,
  resumeStyleJson,
  resumeStylePdfName,
} from "@/lib/resume-style";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

type StyleKind = "resume" | "cover-letter";

type StyleRow = {
  id: string;
  name: string;
  previewPdf: string;
  driveFileId: string;
  googleConnectionId: string;
  updatedAt: Date;
};

type StyleDelegate = {
  findMany: (args: { select: { id?: true; name: true } }) => Promise<Array<{ id: string; name: string }>>;
  findUnique: (args: { where: { id: string } }) => Promise<StyleRow | null>;
  create: (args: {
    data: {
      name: string;
      previewPdf: string;
      driveFileId: string;
      googleConnectionId: string;
      styleConfig: Prisma.InputJsonValue;
    };
  }) => Promise<StyleRow>;
  update: (args: {
    where: { id: string };
    data: {
      name: string;
      previewPdf?: string;
      driveFileId?: string;
      googleConnectionId?: string;
      styleConfig?: Prisma.InputJsonValue;
    };
  }) => Promise<StyleRow>;
  delete: (args: { where: { id: string } }) => Promise<unknown>;
};

function styles(kind: StyleKind) {
  return (kind === "resume" ? prisma.resumeStyle : prisma.coverLetterStyle) as unknown as StyleDelegate;
}

function pdfName(kind: StyleKind, name: string) {
  return kind === "resume" ? resumeStylePdfName(name) : coverLetterStylePdfName(name);
}

function upload(kind: StyleKind) {
  return kind === "resume" ? uploadResumeStylePdf : uploadCoverLetterStylePdf;
}

/** Reads the style configuration from the PDF, or says why generated documents could not follow it. */
async function checkStyle(kind: StyleKind, bytes: Uint8Array) {
  const analysis = await analyzeStylePdf(kind === "resume" ? "resume" : "cover", bytes).catch(() => ({
    error: "The style of this PDF could not be read.",
  }));
  return "error" in analysis ? analysis : { config: styleConfigData(analysis.spec), report: styleReport(analysis.spec) };
}

export async function createDocumentStyle(
  kind: StyleKind,
  signer: { id: string; email: string },
  request: Request,
) {
  const parsed = await readResumeStyleRequest(request, true);
  if (parsed.error || !parsed.bytes) {
    return NextResponse.json({ error: parsed.error || "Choose a PDF file." }, { status: 400 });
  }

  const existing = await styles(kind).findMany({ select: { name: true } });
  if (existing.some((style) => style.name.toLowerCase() === parsed.name.toLowerCase())) {
    return NextResponse.json({ error: "That style already exists." }, { status: 409 });
  }

  const checked = await checkStyle(kind, parsed.bytes);
  if ("error" in checked) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }

  let uploaded: { fileId: string; link: string; connectionId: string } | null = null;
  try {
    uploaded = await upload(kind)(signer, pdfName(kind, parsed.name), parsed.bytes);
    const style = await styles(kind).create({
      data: {
        name: parsed.name,
        previewPdf: uploaded.link,
        driveFileId: uploaded.fileId,
        googleConnectionId: uploaded.connectionId,
        styleConfig: checked.config,
      },
    });
    return NextResponse.json({ style: resumeStyleJson(style), report: checked.report });
  } catch (error) {
    if (uploaded) {
      await deleteResumeStylePdf(uploaded.connectionId, uploaded.fileId).catch(() => undefined);
    }
    return styleError(error);
  }
}

export async function updateDocumentStyle(kind: StyleKind, signer: { id: string; email: string }, id: string, request: Request) {
  const parsed = await readResumeStyleRequest(request, false);
  if (parsed.error) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const current = await styles(kind).findUnique({ where: { id } });
  if (!current) {
    return NextResponse.json({ error: "That style was not found." }, { status: 404 });
  }

  const existing = await styles(kind).findMany({ select: { id: true, name: true } });
  if (existing.some((style) => style.id !== id && style.name.toLowerCase() === parsed.name.toLowerCase())) {
    return NextResponse.json({ error: "That style already exists." }, { status: 409 });
  }

  const checked = parsed.bytes ? await checkStyle(kind, parsed.bytes) : null;
  if (checked && "error" in checked) {
    return NextResponse.json({ error: checked.error }, { status: 400 });
  }

  let uploaded: { fileId: string; link: string; connectionId: string } | null = null;
  try {
    if (parsed.bytes) {
      uploaded = await upload(kind)(signer, pdfName(kind, parsed.name), parsed.bytes);
    } else if (current.driveFileId) {
      await renameResumeStylePdf(current.googleConnectionId, current.driveFileId, pdfName(kind, parsed.name)).catch(
        () => undefined,
      );
    }

    const style = await styles(kind).update({
      where: { id },
      data: uploaded
        ? {
            name: parsed.name,
            previewPdf: uploaded.link,
            driveFileId: uploaded.fileId,
            googleConnectionId: uploaded.connectionId,
            styleConfig: checked?.config,
          }
        : { name: parsed.name },
    });

    if (uploaded && current.driveFileId && current.driveFileId !== uploaded.fileId) {
      await deleteResumeStylePdf(current.googleConnectionId, current.driveFileId).catch(() => undefined);
    }

    return NextResponse.json({ style: resumeStyleJson(style), report: checked?.report });
  } catch (error) {
    if (uploaded) {
      await deleteResumeStylePdf(uploaded.connectionId, uploaded.fileId).catch(() => undefined);
    }
    return styleError(error);
  }
}

export async function deleteDocumentStyle(kind: StyleKind, id: string) {
  const current = await styles(kind).findUnique({ where: { id } });
  if (!current) {
    return NextResponse.json({ error: "That style was not found." }, { status: 404 });
  }

  try {
    await styles(kind).delete({ where: { id } });
  } catch (error) {
    return styleError(error);
  }

  await deleteResumeStylePdf(current.googleConnectionId, current.driveFileId).catch(() => undefined);
  return NextResponse.json({ ok: true });
}

export async function previewDocumentStyle(kind: StyleKind, id: string) {
  const style = await styles(kind).findUnique({ where: { id } });
  if (!style?.driveFileId) {
    return NextResponse.json({ error: "That style has no PDF." }, { status: 404 });
  }

  try {
    const bytes = await downloadResumeStylePdf(style.googleConnectionId, style.driveFileId);
    if (!bytes) {
      return NextResponse.json({ error: "Could not load this PDF." }, { status: 404 });
    }
    const png = await renderPdfFirstPage(bytes);
    return new NextResponse(new Uint8Array(png), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch (error) {
    const message =
      error instanceof DriveActionError
        ? error.message
        : error instanceof Error && error.message === "This Google account needs to be connected again."
          ? error.message
          : "Could not show this PDF.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

function styleError(error: unknown) {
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
