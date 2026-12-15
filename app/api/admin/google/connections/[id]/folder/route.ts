import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as { folderId?: string; folderName?: string };
  const folderId = body.folderId?.trim() ?? "";
  const folderName = body.folderName?.trim() ?? "";
  if (!folderId || !folderName) {
    return NextResponse.json({ error: "Choose a destination folder." }, { status: 400 });
  }

  try {
    const connection = await prisma.googleConnection.update({
      where: { id },
      data: { folderId, folderName },
      select: { id: true, email: true, folderId: true, folderName: true },
    });
    return NextResponse.json({ connection });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That Google account was not found." }, { status: 404 });
    }
    throw error;
  }
}
