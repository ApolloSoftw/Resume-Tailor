import { generateBidDocument } from "@/lib/generate-bid-documents";
import { profileHeldByAccount } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      profile: {
        select: {
          deletedStatus: true,
          accountHold: { select: { accountId: true, account: { select: { permission: true } } } },
        },
      },
    },
  });
  if (!bid || !profileHeldByAccount(bid.profile, auth.id)) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }

  const generated = await generateBidDocument(id);
  if (generated.error) {
    return NextResponse.json(
      {
        error: generated.error,
        resumeLink: generated.resumeLink,
        coverLetterLink: generated.coverLetterLink,
      },
      { status: generated.status },
    );
  }
  return NextResponse.json({
    resumeLink: generated.resumeLink,
    coverLetterLink: generated.coverLetterLink,
    cost: generated.cost,
  });
}
