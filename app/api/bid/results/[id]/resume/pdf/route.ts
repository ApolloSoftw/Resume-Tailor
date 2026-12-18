import { tailoredResumeFile } from "@/lib/resume-file";
import { contentDisposition } from "@/lib/resume-pdf";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const account = await prisma.account.findFirst({
    where: { OR: [{ id: auth.id }, { email: auth.email }] },
    select: { id: true },
  });
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      profile: {
        include: {
          accountHold: { select: { accountId: true } },
          resumeStyle: { select: { driveFileId: true, googleConnectionId: true } },
        },
      },
    },
  });
  if (!account || !bid || bid.profile.accountHold?.accountId !== account.id || bid.profile.deletedStatus) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }

  const file = await tailoredResumeFile({
    resumeJson: bid.resumeJson,
    styleConnectionId: bid.profile.resumeStyle?.googleConnectionId ?? "",
    styleFileId: bid.profile.resumeStyle?.driveFileId ?? "",
    profileName: bid.profile.name,
  });
  if (!("pdf" in file)) return NextResponse.json({ error: file.error }, { status: file.status });
  return new NextResponse(new Uint8Array(file.pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": contentDisposition(file.filename),
      "Cache-Control": "no-store",
    },
  });
}
