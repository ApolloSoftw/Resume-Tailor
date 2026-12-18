import { enqueueJobAdd } from "@/lib/job-add-queue";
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
  const result = await enqueueJobAdd(() => syncJobToSheets(id, auth));
  if (!result) {
    return NextResponse.json({ error: "That job was not found." }, { status: 404 });
  }
  return NextResponse.json(result);
}
