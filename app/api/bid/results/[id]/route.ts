import { bidAction, jobActivityDetail, recordActivity } from "@/lib/activity";
import { bannedBidMessage, bannedCompanyFor } from "@/lib/banned-companies";
import { BID_STATUSES } from "@/lib/bid-status";
import { profileHeldByAccount, profileHoldInclude } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

const STATUSES = BID_STATUSES;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as { status?: string; reason?: string };
  const status = STATUSES.find((item) => item === body.status);
  if (!status || status === "scheduled_interview") {
    return NextResponse.json({ error: "Choose Pending, Success, Failed, or Expired." }, { status: 400 });
  }

  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      jobUrl: { select: { company: true, role: true } },
      profile: {
        select: {
          name: true,
          deletedStatus: true,
          ...profileHoldInclude,
        },
      },
    },
  });
  if (!bid || !profileHeldByAccount(bid.profile, auth.id)) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }
  if (bid.bidStatus !== "pending") {
    return NextResponse.json({ error: "This bid is no longer pending." }, { status: 409 });
  }
  const banned = await bannedCompanyFor(bid.jobUrl.company);
  if (banned) {
    return NextResponse.json({ error: bannedBidMessage(banned.name) }, { status: 409 });
  }

  const reason = status === "failed" ? (body.reason ?? "").trim().slice(0, 2000) : "";
  const appliedAt = new Date();
  const detail = jobActivityDetail(bid.jobUrl.company, bid.jobUrl.role, bid.profile.name);

  const saved = await prisma.jobProfile.update({
    where: { id },
    data: { bidStatus: status, reason, bidDate: appliedAt },
    select: { id: true, bidStatus: true, reason: true, bidDate: true },
  });
  const action = bidAction(saved.bidStatus);
  if (action !== "Bid pending") {
    await recordActivity({
      actorId: auth.id,
      actorName: auth.name,
      action,
      detail: reason ? `${detail} · ${reason}` : detail,
      at: appliedAt,
    });
  }

  return NextResponse.json({
    id: saved.id,
    status: saved.bidStatus,
    reason: saved.reason,
    date: new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York" }).format(saved.bidDate),
  });
}
