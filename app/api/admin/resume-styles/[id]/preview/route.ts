import { DriveActionError, downloadResumeStylePdf } from "@/lib/google-resume-style";
import { prisma } from "@/lib/prisma";
import { renderPdfFirstPage } from "@/lib/resume-style-preview";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const style = await prisma.resumeStyle.findUnique({ where: { id } });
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
    const message = error instanceof DriveActionError ? error.message : "Could not show this PDF.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
