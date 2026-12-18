import { loadBidWorkspace } from "@/lib/bid-workspace";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await requirePortal("BID");
  if (auth instanceof NextResponse) return auth;
  return NextResponse.json(await loadBidWorkspace(auth));
}
