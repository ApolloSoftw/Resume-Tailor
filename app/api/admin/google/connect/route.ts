import { googleAuthUrl } from "@/lib/google-oauth";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const connectionId = new URL(request.url).searchParams.get("connectionId");
  try {
    const url = await googleAuthUrl(request, connectionId);
    return NextResponse.json({ url });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not start Google sign-in.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
