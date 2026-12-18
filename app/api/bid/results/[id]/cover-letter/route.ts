import { profileHeldByAccount } from "@/lib/profile-admin";
import { tailoredCoverLetterFile } from "@/lib/resume-file";
import { contentDisposition } from "@/lib/resume-pdf";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

function letterDate(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

function locationLine(address: string, city: string, state: string) {
  const place = [city, state].filter(Boolean).join(", ");
  return [address.trim(), place].filter(Boolean).join(", ");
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
          accountHold: { select: { accountId: true, account: { select: { permission: true } } } },
          coverLetterStyle: { select: { driveFileId: true, googleConnectionId: true } },
        },
      },
    },
  });
  if (!bid || !profileHeldByAccount(bid.profile, auth.id)) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }

  const file = await tailoredCoverLetterFile({
    coverLetterJson: bid.coverLetterJson,
    styleConnectionId: bid.profile.coverLetterStyle?.googleConnectionId ?? "",
    styleFileId: bid.profile.coverLetterStyle?.driveFileId ?? "",
    profile: {
      name: bid.profile.name,
      email: bid.profile.email,
      phone: bid.profile.phone,
      location: locationLine(bid.profile.address, bid.profile.city, bid.profile.state),
      linkedin: bid.profile.linkedinUrl,
    },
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
