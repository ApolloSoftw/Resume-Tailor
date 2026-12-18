import { urlSheetsForJobGather } from "@/lib/profile-sheet";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const auth = await requirePortal("JOB_GATHER");
  if (auth instanceof NextResponse) return auth;

  const techSkillId = new URL(request.url).searchParams.get("techSkillId")?.trim() ?? "";
  if (techSkillId) {
    const skill = await prisma.techSkill.findUnique({ where: { id: techSkillId }, select: { id: true } });
    if (!skill) {
      return NextResponse.json({ error: "That tech stack was not found." }, { status: 400 });
    }
  }

  const sheets = await urlSheetsForJobGather(techSkillId, auth.id);
  if (sheets.length === 0) {
    return NextResponse.json(
      {
        error: techSkillId
          ? "No profile with this tech stack has a URL sheet."
          : "No profile has a URL sheet yet.",
      },
      { status: 404 },
    );
  }
  return NextResponse.json({ sheets });
}
