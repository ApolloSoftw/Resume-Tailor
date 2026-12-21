import { parseProfileWrite } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as {
    enabled?: boolean;
    deleted?: boolean;
    name?: string;
    email?: string;
    password?: string;
    phone?: string;
    age?: number | null;
    address?: string;
    city?: string;
    state?: string;
    zipcode?: string;
    linkedinUrl?: string;
    workHistory?: unknown;
    education?: unknown;
    techSkillIds?: string[];
    resumeStyleId?: string | null;
    coverLetterStyleId?: string | null;
    pendingSeekLimit?: number | null;
  };

  if (body.deleted === true) {
    const profile = await prisma.profile.update({
      where: { id },
      data: { deletedStatus: true },
    });
    return NextResponse.json({ profile });
  }

  if ("techSkillIds" in body) {
    const requested = body.techSkillIds;
    if (!Array.isArray(requested) || requested.some((skillId) => typeof skillId !== "string")) {
      return NextResponse.json({ error: "Choose tech stacks." }, { status: 400 });
    }
    const techSkillIds = [...new Set(requested.map((skillId) => skillId.trim()).filter(Boolean))];
    const profile = await prisma.profile.findUnique({ where: { id }, select: { id: true } });
    if (!profile) return NextResponse.json({ error: "That profile was not found." }, { status: 404 });
    const skills = await prisma.techSkill.findMany({
      where: { id: { in: techSkillIds } },
      orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
      select: { id: true, name: true },
    });
    if (skills.length !== techSkillIds.length) {
      return NextResponse.json({ error: "One of those tech stacks was not found." }, { status: 404 });
    }
    await prisma.$transaction([
      prisma.profileTechSkill.deleteMany({ where: { profileId: id } }),
      ...(techSkillIds.length > 0
        ? [prisma.profileTechSkill.createMany({ data: techSkillIds.map((techSkillId) => ({ profileId: id, techSkillId })) })]
        : []),
    ]);
    return NextResponse.json({
      techSkills: skills.map((skill) => ({ id: skill.id, name: skill.name })),
    });
  }

  if ("resumeStyleId" in body) {
    const resumeStyleId = body.resumeStyleId;
    if (resumeStyleId !== null && typeof resumeStyleId !== "string") {
      return NextResponse.json({ error: "Choose one resume style." }, { status: 400 });
    }
    if (resumeStyleId) {
      const style = await prisma.resumeStyle.findUnique({ where: { id: resumeStyleId } });
      if (!style) {
        return NextResponse.json({ error: "That resume style was not found." }, { status: 404 });
      }
    }
    const profile = await prisma.profile.update({
      where: { id },
      data: { resumeStyleId },
      select: { resumeStyle: { select: { id: true, name: true } } },
    });
    return NextResponse.json({
      resumeStyleId: profile.resumeStyle?.id ?? null,
      resumeStyleName: profile.resumeStyle?.name ?? null,
    });
  }

  if ("pendingSeekLimit" in body) {
    const raw = body.pendingSeekLimit;
    let pendingSeekLimit: number | null = null;
    if (raw !== null) {
      if (typeof raw !== "number" || !Number.isInteger(raw) || raw < 0 || raw > 100000) {
        return NextResponse.json(
          { error: "Enter a whole number of 0 or more for the pending job limit." },
          { status: 400 },
        );
      }
      pendingSeekLimit = raw;
    }
    const existing = await prisma.profile.findUnique({ where: { id }, select: { id: true, deletedStatus: true } });
    if (!existing || existing.deletedStatus) {
      return NextResponse.json({ error: "That profile was not found." }, { status: 404 });
    }
    const profile = await prisma.profile.update({
      where: { id },
      data: { pendingSeekLimit },
      select: { pendingSeekLimit: true },
    });
    return NextResponse.json({ pendingSeekLimit: profile.pendingSeekLimit });
  }

  if ("coverLetterStyleId" in body) {
    const coverLetterStyleId = body.coverLetterStyleId;
    if (coverLetterStyleId !== null && typeof coverLetterStyleId !== "string") {
      return NextResponse.json({ error: "Choose one cover letter style." }, { status: 400 });
    }
    if (coverLetterStyleId) {
      const style = await prisma.coverLetterStyle.findUnique({ where: { id: coverLetterStyleId } });
      if (!style) {
        return NextResponse.json({ error: "That cover letter style was not found." }, { status: 404 });
      }
    }
    const profile = await prisma.profile.update({
      where: { id },
      data: { coverLetterStyleId },
      select: { coverLetterStyle: { select: { id: true, name: true } } },
    });
    return NextResponse.json({
      coverLetterStyleId: profile.coverLetterStyle?.id ?? null,
      coverLetterStyleName: profile.coverLetterStyle?.name ?? null,
    });
  }

  if (typeof body.name === "string") {
    const parsed = parseProfileWrite(body);
    if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

    try {
      await prisma.profile.update({
        where: { id },
        data: parsed.profile,
      });
      return NextResponse.json({ ok: true });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return NextResponse.json({ error: "That email is already used." }, { status: 409 });
      }
      throw error;
    }
  }

  if (typeof body.enabled !== "boolean") {
    return NextResponse.json({ error: "Enabled must be true or false." }, { status: 400 });
  }

  const profile = await prisma.profile.update({
    where: { id },
    data: { enabled: body.enabled },
  });

  return NextResponse.json({ profile });
}
