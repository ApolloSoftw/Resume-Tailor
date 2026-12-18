import { exchangeGoogleCode, readGoogleState, saveGoogleConnection } from "@/lib/google-oauth";
import { publicUrl } from "@/lib/public-url";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await requirePortal("ADMIN");
  const back = publicUrl(request, "/admin/google-drive");
  if (auth instanceof NextResponse) {
    return NextResponse.redirect(publicUrl(request, "/admin/login"));
  }

  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (url.searchParams.get("error") || !code || !state) {
    back.searchParams.set("google", "error");
    back.searchParams.set("reason", "Google sign-in was cancelled.");
    return NextResponse.redirect(back);
  }

  try {
    const { connectionId } = await readGoogleState(state);
    const exchanged = await exchangeGoogleCode(request, code);
    await saveGoogleConnection(connectionId, exchanged.email, exchanged.refreshToken);
    back.searchParams.set("google", "connected");
  } catch (error) {
    back.searchParams.set("google", "error");
    back.searchParams.set(
      "reason",
      error instanceof Error ? error.message : "Could not connect this Google account.",
    );
  }
  return NextResponse.redirect(back);
}
