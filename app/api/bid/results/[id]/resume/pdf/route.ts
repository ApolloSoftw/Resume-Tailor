import { profileHeldByAccount, profileHoldInclude } from "@/lib/profile-admin";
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
          ...profileHoldInclude,
          resumeStyle: { select: { id: true, driveFileId: true, googleConnectionId: true, styleConfig: true } },
        },
      },
    },
  });
  if (!bid || !profileHeldByAccount(bid.profile, auth.id)) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }

  const file = await tailoredResumeFile({
    resumeJson: bid.resumeJson,
    style: bid.profile.resumeStyle,
    profileName: bid.profile.name,
    linkedin: bid.profile.linkedinUrl,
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
