import { BID_STATUSES } from "@/lib/bid-status";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { publishInterviewResume } from "@/lib/schedule-interview";
import { NextResponse } from "next/server";

const STATUSES = BID_STATUSES;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as { status?: string; reason?: string };
  const status = STATUSES.find((item) => item === body.status);
  if (!status) {
    return NextResponse.json({ error: "Choose Pending, Success, Failed, Expired, or Scheduled interview." }, { status: 400 });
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
  if (bid.bidStatus !== "pending") {
    return NextResponse.json({ error: "This bid is no longer pending." }, { status: 409 });
  }

  const reason = status === "failed" ? (body.reason ?? "").trim().slice(0, 2000) : "";
  const appliedAt = new Date();
  if (status === "scheduled_interview") {
    const published = await publishInterviewResume(id, { bidDate: appliedAt });
    if ("error" in published) {
      return NextResponse.json({ error: published.error }, { status: published.status });
    }
    return NextResponse.json({
      id,
      status: "scheduled_interview",
      reason: "",
      resumePdfLink: published.resumePdfLink,
      date: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(appliedAt),
    });
  }

  const saved = await prisma.jobProfile.update({
    where: { id },
    data: { bidStatus: status, reason, bidDate: appliedAt },
    select: { id: true, bidStatus: true, reason: true, bidDate: true },
  });

  return NextResponse.json({
    id: saved.id,
    status: saved.bidStatus,
    reason: saved.reason,
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(saved.bidDate),
  });
}
