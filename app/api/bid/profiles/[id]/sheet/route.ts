import { profileHeldByAccount } from "@/lib/profile-admin";
import { urlSheetForProfile } from "@/lib/profile-sheet";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const profile = await prisma.profile.findUnique({
    where: { id },
    include: {
      techSkills: { select: { techSkillId: true } },
      accountHold: { select: { accountId: true, account: { select: { permission: true } } } },
    },
  });
  if (!profile || !profileHeldByAccount(profile, auth.id)) {
    return NextResponse.json({ error: "That profile was not found." }, { status: 404 });
  }

  const sheet = await urlSheetForProfile(profile);
  if ("error" in sheet) {
    return NextResponse.json({ error: sheet.error }, { status: sheet.status });
  }
  return NextResponse.json({ url: sheet.url });
}
