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
  const body = (await request.json()) as {
    googleConnectionId?: string | null;
    folderId?: string;
    folderName?: string;
  };
  const googleConnectionId = body.googleConnectionId?.trim() || null;
  const driveFolderId = body.folderId?.trim() ?? "";
  const driveFolderName = body.folderName?.trim() ?? "";
  if (driveFolderId && !googleConnectionId) {
    return NextResponse.json({ error: "Choose a Google account before the folder." }, { status: 400 });
  }
  if (googleConnectionId) {
    const connection = await prisma.googleConnection.findUnique({
      where: { id: googleConnectionId },
      select: { id: true },
    });
    if (!connection) {
      return NextResponse.json({ error: "That Google account is not connected." }, { status: 404 });
    }
  }

  try {
    const account = await prisma.account.update({
      where: { id },
      data: {
        googleConnectionId,
        driveFolderId: googleConnectionId ? driveFolderId : "",
        driveFolderName: googleConnectionId ? driveFolderName : "",
      },
      include: { googleConnection: { select: { email: true } } },
    });
    return NextResponse.json({
      googleConnectionId: account.googleConnectionId,
      driveFolderId: account.driveFolderId,
      driveFolderName: account.driveFolderName,
      googleEmail: account.googleConnection?.email ?? null,
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That account was not found." }, { status: 404 });
    }
    throw error;
  }
}
