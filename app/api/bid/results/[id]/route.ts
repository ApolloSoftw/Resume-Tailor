import { requirePortal } from "@/lib/require-portal";
import { prisma } from "@/lib/prisma";
import { NextResponse } from "next/server";

const STATUSES = ["pending", "done", "failed"] as const;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as { status?: string; reason?: string };
  const status = STATUSES.find((item) => item === body.status);
  if (!status) {
    return NextResponse.json({ error: "Choose Pending, Done, or Failed." }, { status: 400 });
  }

  const account = await prisma.account.findFirst({
    where: { OR: [{ id: auth.id }, { email: auth.email }] },
    select: { id: true },
  });
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: { profile: { select: { accountHold: { select: { accountId: true } } } } },
  });
  if (!account || !bid || bid.profile.accountHold?.accountId !== account.id) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }

  const reason = status === "failed" ? (body.reason ?? "").trim().slice(0, 2000) : "";
  const saved = await prisma.jobProfile.update({
    where: { id },
    data: { bidStatus: status, reason },
    select: { id: true, bidStatus: true, reason: true },
  });

  return NextResponse.json({ id: saved.id, status: saved.bidStatus, reason: saved.reason });
}
