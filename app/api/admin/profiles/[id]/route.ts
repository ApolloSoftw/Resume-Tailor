import { asEducation, asWorkHistory } from "@/lib/profile-fields";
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
    linkedinUrl?: string;
    workHistory?: unknown;
    education?: unknown;
    techSkillId?: string | null;
  };

  if (body.deleted === true) {
    const profile = await prisma.profile.update({
      where: { id },
      data: { deletedStatus: true },
    });
    return NextResponse.json({ profile });
  }

  if ("techSkillId" in body) {
    const techSkillId = body.techSkillId;
    if (techSkillId !== null && typeof techSkillId !== "string") {
      return NextResponse.json({ error: "Choose one tech skill." }, { status: 400 });
    }
    if (techSkillId) {
      const skill = await prisma.techSkill.findUnique({ where: { id: techSkillId } });
      if (!skill) {
        return NextResponse.json({ error: "That tech skill was not found." }, { status: 404 });
      }
    }
    const profile = await prisma.profile.update({
      where: { id },
      data: { techSkillId },
      select: { techSkill: { select: { id: true, name: true } } },
    });
    return NextResponse.json({
      techSkillId: profile.techSkill?.id ?? null,
      techSkillName: profile.techSkill?.name ?? null,
    });
  }

  if (typeof body.name === "string") {
    const name = body.name.trim();
    const email = body.email?.trim().toLowerCase() ?? "";
    if (!name || !email) {
      return NextResponse.json({ error: "Name and email are required." }, { status: 400 });
    }
    const age =
      body.age === null || body.age === undefined || Number.isNaN(body.age) ? null : Math.trunc(body.age);
    const linkedinUrl = normalizeLinkedinUrl(body.linkedinUrl ?? "");
    if (linkedinUrl === null) {
      return NextResponse.json({ error: "Enter a LinkedIn URL." }, { status: 400 });
    }

    try {
      await prisma.profile.update({
        where: { id },
        data: {
          name,
          email,
          password: body.password ?? "",
          phone: body.phone?.trim() ?? "",
          age,
          address: body.address?.trim() ?? "",
          city: body.city?.trim() ?? "",
          state: body.state?.trim() ?? "",
          linkedinUrl,
          workHistory: asWorkHistory(body.workHistory),
          education: asEducation(body.education),
        },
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

function normalizeLinkedinUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    url.protocol = "https:";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
