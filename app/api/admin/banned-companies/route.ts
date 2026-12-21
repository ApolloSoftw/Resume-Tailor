import { companyNameKey } from "@/lib/banned-companies";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

function cleanName(value: unknown) {
  return typeof value === "string" ? value.trim().replace(/\s+/g, " ").slice(0, 200) : "";
}

export async function GET() {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const companies = await prisma.bannedCompany.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return NextResponse.json({ companies });
}

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json().catch(() => ({}))) as { name?: unknown };
  const name = cleanName(body.name);
  if (!name) {
    return NextResponse.json({ error: "Enter a company name." }, { status: 400 });
  }

  try {
    const company = await prisma.bannedCompany.create({
      data: { name, nameKey: companyNameKey(name) },
      select: { id: true, name: true },
    });
    return NextResponse.json({ company });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That company is already banned." }, { status: 409 });
    }
    throw error;
  }
}
