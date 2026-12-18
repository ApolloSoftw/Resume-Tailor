import { parseAdminJobUrlInput, serializeAdminJobUrl } from "@/lib/admin-job-url";
import { jobActivityDetail, recordActivity } from "@/lib/activity";
import { findDuplicateJob } from "@/lib/job-url-match";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

async function stackName(stackId: string) {
  if (!stackId) return "";
  const skill = await prisma.techSkill.findUnique({
    where: { id: stackId },
    select: { name: true },
  });
  return skill?.name ?? "";
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const parsed = parseAdminJobUrlInput((await request.json()) as Record<string, unknown>);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  if (parsed.data.stack) {
    const skill = await prisma.techSkill.findUnique({
      where: { id: parsed.data.stack },
      select: { id: true },
    });
    if (!skill) {
      return NextResponse.json({ error: "That tech stack was not found." }, { status: 400 });
    }
  }

  const duplicate =
    (await findDuplicateJob({
      companyApplicationLink: parsed.data.companyApplicationLink,
      platform: parsed.data.platform,
      platformKey: parsed.data.jobPlatformLink,
    })) ||
    (parsed.data.jobPlatformLink
      ? await prisma.jobUrl.findFirst({ where: { jobPlatformLink: parsed.data.jobPlatformLink } })
      : null);
  if (duplicate && duplicate.id !== id) {
    return NextResponse.json({ error: "That job URL is already saved." }, { status: 409 });
  }

  try {
    const job = await prisma.jobUrl.update({
      where: { id },
      data: parsed.data,
    });
    await recordActivity({
      actorId: auth.id,
      actorName: auth.name,
      action: "Updated job URL",
      detail: jobActivityDetail(job.company, job.role),
    });
    return NextResponse.json({
      job: serializeAdminJobUrl(job, await stackName(job.stack)),
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That job URL was not found." }, { status: 404 });
    }
    throw error;
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const existing = await prisma.jobUrl.findUnique({
    where: { id },
    select: { id: true, company: true, role: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "That job URL was not found." }, { status: 404 });
  }

  await prisma.jobUrl.delete({ where: { id } });
  await recordActivity({
    actorId: auth.id,
    actorName: auth.name,
    action: "Deleted job URL",
    detail: jobActivityDetail(existing.company, existing.role),
  });
  return NextResponse.json({ ok: true });
}
