import { cleanPrompt } from "@/lib/profile-fields";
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
  const body = (await request.json()) as { name?: string; prompt?: string };
  if (typeof body.prompt === "string") {
    const cleaned = cleanPrompt(body.prompt);
    if (cleaned.error) return NextResponse.json({ error: cleaned.error }, { status: 400 });
    try {
      const skill = await prisma.techSkill.update({
        where: { id },
        data: { basicPrompt: cleaned.prompt },
      });
      return NextResponse.json({
        skill: { id: skill.id, name: skill.name, prompt: skill.basicPrompt },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
        return NextResponse.json({ error: "That stack was not found." }, { status: 404 });
      }
      throw error;
    }
  }

  const name = body.name?.trim() ?? "";
  if (!name) {
    return NextResponse.json({ error: "Enter a stack name." }, { status: 400 });
  }

  const existing = await prisma.techSkill.findMany({ select: { id: true, name: true } });
  const duplicate = existing.some(
    (skill) => skill.id !== id && skill.name.toLowerCase() === name.toLowerCase(),
  );
  if (duplicate) {
    return NextResponse.json({ error: "That stack already exists." }, { status: 409 });
  }

  try {
    const skill = await prisma.techSkill.update({
      where: { id },
      data: { name },
    });
    return NextResponse.json({ skill: { id: skill.id, name: skill.name } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That stack was not found." }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That stack already exists." }, { status: 409 });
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
  try {
    await prisma.techSkill.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That stack was not found." }, { status: 404 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
