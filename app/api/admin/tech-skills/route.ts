import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as { name?: string };
  const name = body.name?.trim() ?? "";
  if (!name) {
    return NextResponse.json({ error: "Enter a stack name." }, { status: 400 });
  }

  const existing = await prisma.techSkill.findMany({ select: { name: true } });
  const duplicate = existing.some((skill) => skill.name.toLowerCase() === name.toLowerCase());
  if (duplicate) {
    return NextResponse.json({ error: "That stack already exists." }, { status: 409 });
  }

  const last = await prisma.techSkill.findFirst({ orderBy: { sortOrder: "desc" } });

  try {
    const skill = await prisma.techSkill.create({
      data: { name, sortOrder: (last?.sortOrder ?? 0) + 1 },
    });
    return NextResponse.json({ skill: { id: skill.id, name: skill.name, prompt: skill.basicPrompt } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That stack already exists." }, { status: 409 });
    }
    throw error;
  }
}
