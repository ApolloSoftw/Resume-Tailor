import { asPermissions } from "@/lib/account-permissions";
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
  const body = (await request.json()) as { permission?: unknown };
  const permission = asPermissions(body.permission);
  if (!Array.isArray(body.permission) || permission.length === 0) {
    return NextResponse.json({ error: "Choose at least one permission." }, { status: 400 });
  }

  try {
    const account = await prisma.$transaction(async (tx) => {
      const updated = await tx.account.update({
        where: { id },
        data: { permission },
        include: { googleConnection: { select: { email: true } } },
      });
      if (permission.length === 0) {
        await tx.accountProfile.deleteMany({ where: { accountId: id } });
      }
      return updated;
    });
    return NextResponse.json({
      account: {
        id: account.id,
        name: account.name,
        email: account.email,
        permission: asPermissions(account.permission),
        googleConnectionId: account.googleConnectionId,
        driveFolderId: account.driveFolderId,
        driveFolderName: account.driveFolderName,
        googleEmail: account.googleConnection?.email ?? null,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That account was not found." }, { status: 404 });
    }
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json({ error: "That email is already used." }, { status: 409 });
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
    await prisma.apiKey.deleteMany({ where: { accountId: id } });
    await prisma.account.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025") {
      return NextResponse.json({ error: "That account was not found." }, { status: 404 });
    }
    throw error;
  }

  return NextResponse.json({ ok: true });
}
