import { profileHeldByAccount, profileHoldInclude } from "@/lib/profile-admin";
import { tailoredCoverLetterFile } from "@/lib/resume-file";
import { contentDisposition, parseResumeJson } from "@/lib/resume-pdf";
import { profilePlace } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function coverTitle(resumeJson: string) {
  return parseResumeJson(resumeJson)?.headline.replace(/\*\*/g, "").trim() ?? "";
}

function letterDate(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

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
          coverLetterStyle: { select: { id: true, driveFileId: true, googleConnectionId: true, styleConfig: true } },
        },
      },
    },
  });
  if (!bid || !profileHeldByAccount(bid.profile, auth.id)) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }

  const file = await tailoredCoverLetterFile({
    coverLetterJson: bid.coverLetterJson,
    style: bid.profile.coverLetterStyle,
    profile: {
      name: bid.profile.name,
      email: bid.profile.email,
      phone: bid.profile.phone,
      location: profilePlace(bid.profile.city, bid.profile.state, ""),
      linkedin: bid.profile.linkedinUrl,
    },
    title: coverTitle(bid.resumeJson),
    dateLabel: letterDate(bid.bidDate),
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
