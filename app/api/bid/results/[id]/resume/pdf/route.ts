import { profileHeldByAccount } from "@/lib/profile-admin";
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
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      profile: {
        include: {
          accountHold: { select: { accountId: true, account: { select: { permission: true } } } },
          resumeStyle: { select: { driveFileId: true, googleConnectionId: true } },
        },
      },
    },
  });
  if (!bid || !profileHeldByAccount(bid.profile, auth.id)) {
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
