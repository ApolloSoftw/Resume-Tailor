import { accessTokenForConnection, googleAppCredentials } from "@/lib/google-oauth";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const { id } = await context.params;
  const connection = await prisma.googleConnection.findUnique({
    where: { id },
    select: { refreshTokenEncrypted: true },
  });
  if (!connection) {
    return NextResponse.json({ error: "That Google account was not found." }, { status: 404 });
  }

  const credentials = await googleAppCredentials();
  if (!credentials.pickerApiKey || !credentials.appId) {
    return NextResponse.json(
      { error: "Add the Picker API key and Cloud project number in Google Drive settings." },
      { status: 400 },
    );
  }

  try {
    const accessToken = await accessTokenForConnection(connection.refreshTokenEncrypted);
    return NextResponse.json({
      accessToken,
      pickerApiKey: credentials.pickerApiKey,
      appId: credentials.appId,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not open Google Drive.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
