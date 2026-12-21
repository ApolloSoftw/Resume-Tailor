import { bannedCompanyFor, bannedCompanyMessage } from "@/lib/banned-companies";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const auth = await requirePortal("JOB_GATHER");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json().catch(() => ({}))) as { company?: unknown };
  const company = typeof body.company === "string" ? body.company.trim().slice(0, 200) : "";
  const banned = company ? await bannedCompanyFor(company) : null;
  if (!banned) {
    return NextResponse.json({ bannedCompany: false, notice: "" });
  }
  return NextResponse.json({
    bannedCompany: true,
    notice: bannedCompanyMessage(banned.name),
  });
}
