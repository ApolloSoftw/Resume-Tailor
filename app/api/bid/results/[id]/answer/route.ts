import { adminAccountIdForProfile } from "@/lib/api-key";
import { generateBidAnswer } from "@/lib/bid-answer";
import { splitBidQuestions } from "@/lib/bid-questions";
import { profileHeldByAccount, profileHoldInclude } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { jobPostingText } from "@/lib/resume-generate";
import { resumeJobLink } from "@/lib/resume-job-link";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 180;

async function heldBid(id: string, accountId: string) {
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      jobUrl: true,
      profile: {
        include: profileHoldInclude,
      },
    },
  });
  if (!bid || !profileHeldByAccount(bid.profile, accountId)) return null;
  return bid;
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const bid = await heldBid(id, auth.id);
  if (!bid) return NextResponse.json({ error: "That bid was not found." }, { status: 404 });

  const answers = await prisma.bidAnswer.findMany({
    where: { jobProfileId: id },
    orderBy: { createdAt: "asc" },
    select: { id: true, question: true, answer: true },
  });
  return NextResponse.json({ answers });
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json().catch(() => ({}))) as { question?: string; text?: string; questions?: unknown };
  const listed = Array.isArray(body.questions)
    ? body.questions.filter((item): item is string => typeof item === "string").flatMap((item) => splitBidQuestions(item))
    : [];
  const questions = (listed.length > 0 ? listed : splitBidQuestions(body.text || body.question || "")).slice(0, 20);
  if (questions.length === 0) {
    return NextResponse.json({ error: "Enter a question." }, { status: 400 });
  }

  const bid = await heldBid(id, auth.id);
  if (!bid) {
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
  const saved: Array<{ id: string; question: string; answer: string }> = [];
  let addedCost = 0;
  const accountId = await adminAccountIdForProfile(bid.profileId);

  for (const question of questions) {
    const generated = await generateBidAnswer({
      question,
      resume,
      company: bid.jobUrl.company,
      role: bid.jobUrl.role,
      posting,
      accountId,
    });
    if ("error" in generated) {
      addedCost += generated.cost;
      if (saved.length === 0) {
        if (addedCost) {
          await prisma.jobProfile.update({
            where: { id },
            data: { cost: { increment: addedCost } },
          });
        }
        return NextResponse.json({ error: generated.error }, { status: 502 });
      }
      break;
    }
    const row = await prisma.bidAnswer.create({
      data: { jobProfileId: id, question, answer: generated.answer },
      select: { id: true, question: true, answer: true },
    });
    saved.push(row);
    addedCost += generated.cost;
  }

  const updated = await prisma.jobProfile.update({
    where: { id },
    data: { cost: { increment: addedCost } },
    select: { cost: true },
  });
  return NextResponse.json({
    answers: saved,
    answer: saved[saved.length - 1]?.answer ?? "",
    cost: updated.cost,
  });
}
