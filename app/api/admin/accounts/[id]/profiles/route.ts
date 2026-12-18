import { canHoldProfiles } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

type AssignableProfile = {
  id: string;
  name: string;
  email: string;
  enabled: boolean;
  held: boolean;
  heldBy: string[];
};

async function assignableProfiles(accountId: string): Promise<AssignableProfile[] | null | "cannot-hold"> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { id: true, permission: true },
  });
  if (!account) return null;
  if (!canHoldProfiles(account.permission)) return "cannot-hold";

  const profiles = await prisma.profile.findMany({
    where: { deletedStatus: false },
    orderBy: [{ enabled: "desc" }, { name: "asc" }],
    select: {
      id: true,
      name: true,
      email: true,
      enabled: true,
      accountHolds: {
        orderBy: { createdAt: "asc" },
        select: {
          accountId: true,
          account: { select: { name: true, email: true, permission: true } },
        },
      },
    },
  });

  return profiles.map((profile) => {
    const holds = profile.accountHolds.filter((hold) => canHoldProfiles(hold.account.permission));
    return {
      id: profile.id,
      name: profile.name,
      email: profile.email,
      enabled: profile.enabled,
      held: holds.some((hold) => hold.accountId === accountId),
      heldBy: holds
        .filter((hold) => hold.accountId !== accountId)
        .map((hold) => hold.account.name.trim() || hold.account.email),
    };
  });
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const profiles = await assignableProfiles(id);
  if (profiles === "cannot-hold") {
    return NextResponse.json({ error: "This account cannot hold profiles." }, { status: 400 });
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
  if (!canHoldProfiles(account.permission)) {
    return NextResponse.json({ error: "This account cannot hold profiles." }, { status: 400 });
  }

  const selected = await prisma.profile.findMany({
    where: { id: { in: profileIds }, deletedStatus: false },
    select: { id: true },
  });
  if (selected.length !== profileIds.length) {
    return NextResponse.json({ error: "One of those profiles is not available." }, { status: 400 });
  }

  await prisma.$transaction(async (tx) => {
    await tx.accountProfile.deleteMany({ where: { accountId: id } });
    if (profileIds.length > 0) {
      await tx.accountProfile.createMany({
        data: profileIds.map((profileId) => ({ accountId: id, profileId })),
      });
    }
  });

  const profiles = await assignableProfiles(id);
  return NextResponse.json({ profiles: Array.isArray(profiles) ? profiles : [] });
}
