import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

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
    include: { profile: { include: { accountHold: { select: { accountId: true } } } } },
  });
  if (!account || !bid || bid.profile.accountHold?.accountId !== account.id || bid.profile.deletedStatus) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }
  const json = bid.coverLetterJson.trim();
  if (!json) return NextResponse.json({ error: "This bid has no cover letter." }, { status: 404 });
  return new NextResponse(json, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}
