import { resumePlainText } from "@/lib/resume-text";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: { profile: { select: { deletedStatus: true, name: true } }, jobUrl: { select: { company: true, role: true } } },
  });
  if (!bid || bid.profile.deletedStatus) {
    return NextResponse.json({ error: "That application was not found." }, { status: 404 });
  }
  const json = bid.resumeJson.trim();
  if (!json || json.toLowerCase() === "none") {
    return NextResponse.json({ error: "This application has no resume." }, { status: 404 });
  }
  return NextResponse.json({
    text: resumePlainText(json),
    profileName: bid.profile.name,
    company: bid.jobUrl.company,
    role: bid.jobUrl.role,
  });
}
