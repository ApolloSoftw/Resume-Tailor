import { generateBidAnswer } from "@/lib/bid-answer";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { jobPostingText } from "@/lib/resume-generate";
import { resumeJobLink } from "@/lib/resume-job-link";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { question?: string };
  const question = body.question?.trim().slice(0, 2000) ?? "";
  if (!question) {
    return NextResponse.json({ error: "Enter a question." }, { status: 400 });
  }

  const account = await prisma.account.findFirst({
    where: { OR: [{ id: auth.id }, { email: auth.email }] },
    select: { id: true },
  });
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      jobUrl: true,
      profile: { include: { accountHold: { select: { accountId: true } } } },
    },
  });
  if (!account || !bid || bid.profile.accountHold?.accountId !== account.id || bid.profile.deletedStatus) {
    return NextResponse.json({ error: "That bid was not found." }, { status: 404 });
  }

  const resume = bid.resumeJson.trim();
  if (!resume || resume.toLowerCase() === "none") {
    return NextResponse.json({ error: "Generate a resume before answering questions." }, { status: 400 });
  }

  const url = resumeJobLink({
    platform: bid.jobUrl.platform,
    jobPlatformLink: bid.jobUrl.jobPlatformLink,
    companyApplicationLink: bid.jobUrl.companyApplicationLink,
  });
  const posting = await jobPostingText(url);
  const generated = await generateBidAnswer({
    question,
    resume,
    company: bid.jobUrl.company,
    role: bid.jobUrl.role,
    posting,
  });
  if ("error" in generated) {
    return NextResponse.json({ error: generated.error }, { status: 502 });
  }

  const updated = await prisma.jobProfile.update({
    where: { id },
    data: { cost: { increment: generated.cost } },
    select: { cost: true },
  });
  return NextResponse.json({ answer: generated.answer, cost: updated.cost });
}
