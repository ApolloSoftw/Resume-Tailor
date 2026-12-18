import { publishInterviewResume } from "@/lib/schedule-interview";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const published = await publishInterviewResume(id, { actor: auth });
  if ("error" in published) {
    return NextResponse.json({ error: published.error }, { status: published.status });
  }
  return NextResponse.json({ status: "scheduled_interview", resumePdfLink: published.resumePdfLink });
}
