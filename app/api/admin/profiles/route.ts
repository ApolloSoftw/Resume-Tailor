import { parseProfileWrite } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as Parameters<typeof parseProfileWrite>[0];
  const parsed = parseProfileWrite(body);
  if ("error" in parsed) return NextResponse.json({ error: parsed.error }, { status: 400 });

  try {
    const profile = await prisma.profile.create({
      data: {
        ...parsed.profile,
        accountHolds: { create: { accountId: auth.id } },
      },
      select: { id: true },
    });
    return NextResponse.json({ id: profile.id });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email is already used." }, { status: 409 });
    }
    throw error;
  }
}
