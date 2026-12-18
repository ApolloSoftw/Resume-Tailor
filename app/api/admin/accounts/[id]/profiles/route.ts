import { isAdminPermission } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";

type AssignableProfile = {
  id: string;
  name: string;
  email: string;
  enabled: boolean;
  held: boolean;
};

async function assignableProfiles(accountId: string): Promise<AssignableProfile[] | null | "not-admin"> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { id: true, permission: true },
  });
  if (!account) return null;
  if (!isAdminPermission(account.permission)) return "not-admin";

  const profiles = await prisma.profile.findMany({
    where: { deletedStatus: false },
    orderBy: [{ enabled: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      enabled: true,
      accountHold: { select: { accountId: true } },
    },
  });

  return profiles
    .filter((profile) => !profile.accountHold || profile.accountHold.accountId === accountId)
    .map((profile) => ({
      id: profile.id,
      name: profile.name,
      email: profile.email,
      enabled: profile.enabled,
      held: profile.accountHold?.accountId === accountId,
    }));
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const profiles = await assignableProfiles(id);
  if (profiles === "not-admin") {
    return NextResponse.json({ error: "Only an admin account can hold profiles." }, { status: 400 });
  }
  if (!profiles) {
    return NextResponse.json({ error: "That account was not found." }, { status: 404 });
  }
  return NextResponse.json({ profiles });
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const body = (await request.json()) as { profileIds?: unknown };
  if (!Array.isArray(body.profileIds) || body.profileIds.some((value) => typeof value !== "string")) {
    return NextResponse.json({ error: "Choose profiles with the checkboxes." }, { status: 400 });
  }
  const profileIds = [...new Set(body.profileIds as string[])];

  const account = await prisma.account.findUnique({ where: { id }, select: { id: true, permission: true } });
  if (!account) {
    return NextResponse.json({ error: "That account was not found." }, { status: 404 });
  }
  if (!isAdminPermission(account.permission)) {
    return NextResponse.json({ error: "Only an admin account can hold profiles." }, { status: 400 });
  }

  const selected = await prisma.profile.findMany({
    where: { id: { in: profileIds }, deletedStatus: false },
    select: { id: true, accountHold: { select: { accountId: true } } },
  });
  if (selected.length !== profileIds.length) {
    return NextResponse.json({ error: "One of those profiles is not available." }, { status: 400 });
  }
  if (selected.some((profile) => profile.accountHold && profile.accountHold.accountId !== id)) {
    return NextResponse.json(
      { error: "One of those profiles is already held by another account." },
      { status: 409 },
    );
  }

  try {
    await prisma.$transaction(async (tx) => {
      await tx.accountProfile.deleteMany({ where: { accountId: id } });
      if (profileIds.length > 0) {
        await tx.accountProfile.createMany({
          data: profileIds.map((profileId) => ({ accountId: id, profileId })),
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "One of those profiles is already held by another account." },
        { status: 409 },
      );
    }
    throw error;
  }

  const profiles = await assignableProfiles(id);
  return NextResponse.json({ profiles: Array.isArray(profiles) ? profiles : [] });
}
