import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  try {
    await prisma.$transaction([
      prisma.account.updateMany({
        where: { googleConnectionId: id },
        data: { googleConnectionId: null, driveFolderId: "", driveFolderName: "" },
      }),
      prisma.googleConnection.delete({ where: { id } }),
    ]);
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That Google account was not found." }, { status: 404 });
    }
    throw error;
  }
  return NextResponse.json({ ok: true });
}
