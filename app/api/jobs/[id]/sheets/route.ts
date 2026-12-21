import { bannedCompanyFor, bannedCompanyMessage } from "@/lib/banned-companies";
import { enqueueJobAdd } from "@/lib/job-add-queue";
import { pendingSeekLimitBlock } from "@/lib/pending-seek-limit";
import { prisma } from "@/lib/prisma";
import { syncJobToSheets } from "@/lib/sync-job-sheets";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const maxDuration = 300;

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("JOB_GATHER");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const job = await prisma.jobUrl.findUnique({ where: { id }, select: { company: true, stack: true } });
  if (!job) {
    return NextResponse.json({ error: "That job was not found." }, { status: 404 });
  }
  const banned = await bannedCompanyFor(job.company);
  if (banned) {
    return NextResponse.json({ error: bannedCompanyMessage(banned.name) }, { status: 400 });
  }
  const result = await enqueueJobAdd(async () => {
    const seekBlock = await pendingSeekLimitBlock(auth.id, job.stack, id);
    if (seekBlock) return { blocked: seekBlock };
    return syncJobToSheets(id, auth);
  });
  if (result && "blocked" in result) {
    return NextResponse.json({ error: result.blocked }, { status: 400 });
  }
  if (!result) {
    return NextResponse.json({ error: "That job was not found." }, { status: 404 });
  }
  return NextResponse.json(result);
}
