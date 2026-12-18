import { applyWorkPrompts, asWorkHistory, cleanPrompt } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as {
    summaryPrompt?: unknown;
    includeSummary?: unknown;
    techSkillPrompt?: unknown;
    includeTechSkills?: unknown;
    workPrompts?: unknown;
  };
  const summary = cleanPrompt(body.summaryPrompt);
  if (summary.error) return NextResponse.json({ error: summary.error }, { status: 400 });
  const techSkill = cleanPrompt(body.techSkillPrompt);
  if (techSkill.error) return NextResponse.json({ error: techSkill.error }, { status: 400 });
  if (typeof body.includeSummary !== "boolean" || typeof body.includeTechSkills !== "boolean") {
    return NextResponse.json({ error: "Choose whether the resume includes each section." }, { status: 400 });
  }

  const profile = await prisma.profile.findUnique({ where: { id } });
  if (!profile || profile.deletedStatus) {
    return NextResponse.json({ error: "That profile was not found." }, { status: 404 });
  }

  const applied = applyWorkPrompts(asWorkHistory(profile.workHistory), body.workPrompts);
  if (applied.error) return NextResponse.json({ error: applied.error }, { status: 400 });

  await prisma.profile.update({
    where: { id },
    data: {
      summaryPrompt: summary.prompt,
      includeSummary: body.includeSummary,
      techSkillPrompt: techSkill.prompt,
      includeTechSkills: body.includeTechSkills,
      workHistory: applied.history,
    },
  });

  return NextResponse.json({
    summaryPrompt: summary.prompt,
    includeSummary: body.includeSummary,
    techSkillPrompt: techSkill.prompt,
    includeTechSkills: body.includeTechSkills,
    workPrompts: applied.history.map((job) => job.prompt),
  });
}
