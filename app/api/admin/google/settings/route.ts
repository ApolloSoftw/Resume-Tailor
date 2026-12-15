import { googleAppCredentials, googleRedirectUri, saveGoogleAppCredentials } from "@/lib/google-oauth";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const credentials = await googleAppCredentials();
  const connections = await prisma.googleConnection.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, email: true, folderId: true, folderName: true },
  });
  return NextResponse.json({
    clientId: credentials.clientId,
    hasClientSecret: credentials.hasClientSecret,
    pickerApiKey: credentials.pickerApiKey,
    appId: credentials.appId,
    redirectUri: googleRedirectUri(request),
    connections,
  });
}

export async function PUT(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as {
    clientId?: string;
    clientSecret?: string;
    pickerApiKey?: string;
    appId?: string;
  };
  await saveGoogleAppCredentials({
    clientId: body.clientId ?? "",
    clientSecret: body.clientSecret,
    pickerApiKey: body.pickerApiKey ?? "",
    appId: body.appId ?? "",
  });
  const credentials = await googleAppCredentials();
  return NextResponse.json({
    clientId: credentials.clientId,
    hasClientSecret: credentials.hasClientSecret,
    pickerApiKey: credentials.pickerApiKey,
    appId: credentials.appId,
  });
}
