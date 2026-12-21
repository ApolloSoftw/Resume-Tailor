import { prisma } from "@/lib/prisma";
import { publicOrigin } from "@/lib/public-url";
import { decryptSecret, encryptSecret } from "@/lib/secret-box";
import { SignJWT, jwtVerify } from "jose";

const GOOGLE_SCOPES = ["openid", "email", "https://www.googleapis.com/auth/drive.file"];

export type GoogleAppCredentials = {
  clientId: string;
  clientSecret: string;
  pickerApiKey: string;
  appId: string;
  hasClientSecret: boolean;
};

function authSecret() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set.");
  return new TextEncoder().encode(secret);
}

export function googleRedirectUri(request: Request) {
  return `${publicOrigin(request)}/api/admin/google/callback`;
}

export async function googleAppCredentials(): Promise<GoogleAppCredentials> {
  const row = await prisma.googleAppConfig.findUnique({ where: { id: "default" } });
  const clientId = row?.clientId.trim() || process.env.GOOGLE_CLIENT_ID?.trim() || "";
  let clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim() || "";
  if (row?.clientSecretEncrypted) {
    clientSecret = decryptSecret(row.clientSecretEncrypted);
  }
  const pickerApiKey = row?.pickerApiKey.trim() || process.env.GOOGLE_PICKER_API_KEY?.trim() || "";
  const appId = row?.appId.trim() || process.env.GOOGLE_APP_ID?.trim() || "";
  return { clientId, clientSecret, pickerApiKey, appId, hasClientSecret: Boolean(clientSecret) };
}

export function missingGoogleAppSettings(credentials: GoogleAppCredentials) {
  const missing: string[] = [];
  if (!credentials.clientId) missing.push("client ID");
  if (!credentials.clientSecret) missing.push("client secret");
  return missing;
}

export async function saveGoogleAppCredentials(input: {
  clientId: string;
  clientSecret?: string;
  pickerApiKey: string;
  appId: string;
}) {
  const current = await prisma.googleAppConfig.findUnique({ where: { id: "default" } });
  const nextSecret = input.clientSecret?.trim()
    ? encryptSecret(input.clientSecret.trim())
    : current?.clientSecretEncrypted || "";
  await prisma.googleAppConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      clientId: input.clientId.trim(),
      clientSecretEncrypted: nextSecret,
      pickerApiKey: input.pickerApiKey.trim(),
      appId: input.appId.trim(),
    },
    update: {
      clientId: input.clientId.trim(),
      clientSecretEncrypted: nextSecret,
      pickerApiKey: input.pickerApiKey.trim(),
      appId: input.appId.trim(),
    },
  });
}

export async function googleAuthUrl(request: Request, connectionId: string | null) {
  const credentials = await googleAppCredentials();
  const missing = missingGoogleAppSettings(credentials);
  if (missing.length > 0) {
    throw new Error(`Add the Google ${missing.join(" and ")} in Google Drive settings first.`);
  }
  const state = await new SignJWT({ purpose: "google-oauth", connectionId })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("10m")
    .sign(authSecret());
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", credentials.clientId);
  url.searchParams.set("redirect_uri", googleRedirectUri(request));
  url.searchParams.set("response_type", "code");
  url.searchParams.set("scope", GOOGLE_SCOPES.join(" "));
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent select_account");
  url.searchParams.set("include_granted_scopes", "false");
  url.searchParams.set("state", state);
  return url.toString();
}

export async function readGoogleState(state: string) {
  const { payload } = await jwtVerify(state, authSecret());
  if (payload.purpose !== "google-oauth") throw new Error("Invalid Google sign-in state.");
  const connectionId = typeof payload.connectionId === "string" ? payload.connectionId : null;
  return { connectionId };
}

type TokenResponse = {
  access_token?: string;
  refresh_token?: string;
  error?: string;
  error_description?: string;
};

export async function exchangeGoogleCode(request: Request, code: string) {
  const credentials = await googleAppCredentials();
  const body = new URLSearchParams({
    code,
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    redirect_uri: googleRedirectUri(request),
    grant_type: "authorization_code",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body });
  const payload = (await response.json()) as TokenResponse;
  if (!response.ok || !payload.access_token) {
    throw new Error(payload.error_description || "Google did not accept the sign-in.");
  }
  const infoResponse = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${payload.access_token}` },
  });
  const info = (await infoResponse.json()) as { email?: string };
  if (!infoResponse.ok || !info.email) {
    throw new Error("Google did not return an account email.");
  }
  return { email: info.email.toLowerCase(), refreshToken: payload.refresh_token ?? "" };
}

export async function accessTokenForRefreshToken(refreshToken: string) {
  const credentials = await googleAppCredentials();
  const missing = missingGoogleAppSettings(credentials);
  if (missing.length > 0) {
    throw new Error(`Add the Google ${missing.join(" and ")} in Google Drive settings first.`);
  }
  const body = new URLSearchParams({
    client_id: credentials.clientId,
    client_secret: credentials.clientSecret,
    refresh_token: refreshToken,
    grant_type: "refresh_token",
  });
  const response = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body });
  const payload = (await response.json()) as TokenResponse;
  if (!response.ok || !payload.access_token) {
    console.error("Google token refresh failed", payload.error || response.status);
    throw new Error("This Google account needs to be connected again.");
  }
  return payload.access_token;
}

async function reattachOrphanDocumentStyles(connectionId: string) {
  const connections = await prisma.googleConnection.findMany({ select: { id: true } });
  if (connections.length !== 1 || connections[0]?.id !== connectionId) return;
  const orphaned = {
    AND: [{ googleConnectionId: { not: "" } }, { googleConnectionId: { notIn: connections.map((connection) => connection.id) } }],
  };
  await prisma.$transaction([
    prisma.resumeStyle.updateMany({ where: orphaned, data: { googleConnectionId: connectionId } }),
    prisma.coverLetterStyle.updateMany({ where: orphaned, data: { googleConnectionId: connectionId } }),
  ]);
}

export async function accessTokenForConnection(refreshTokenEncrypted: string) {
  return accessTokenForRefreshToken(decryptSecret(refreshTokenEncrypted));
}

export function encryptedRefreshToken(refreshToken: string) {
  return encryptSecret(refreshToken);
}

export async function saveGoogleConnection(
  connectionId: string | null,
  email: string,
  refreshToken: string,
) {
  const existingByEmail = await prisma.googleConnection.findUnique({ where: { email } });
  if (connectionId) {
    const current = await prisma.googleConnection.findUnique({ where: { id: connectionId } });
    if (!current) throw new Error("That Google connection was not found.");
    if (existingByEmail && existingByEmail.id !== current.id) {
      throw new Error("That Google account is already connected.");
    }
    if (!refreshToken && email !== current.email) {
      throw new Error("Google did not return a refresh token. Connect the account again.");
    }
    const emailChanged = email !== current.email;
    await prisma.googleConnection.update({
      where: { id: current.id },
      data: {
        email,
        refreshTokenEncrypted: refreshToken ? encryptedRefreshToken(refreshToken) : current.refreshTokenEncrypted,
        ...(emailChanged ? { folderId: "", folderName: "" } : {}),
      },
    });
    if (emailChanged) {
      await prisma.account.updateMany({
        where: { googleConnectionId: current.id },
        data: { driveFolderId: "", driveFolderName: "" },
      });
    }
    await reattachOrphanDocumentStyles(current.id);
    return;
  }

  if (existingByEmail) {
    if (refreshToken) {
      await prisma.googleConnection.update({
        where: { id: existingByEmail.id },
        data: { refreshTokenEncrypted: encryptedRefreshToken(refreshToken) },
      });
    }
    await reattachOrphanDocumentStyles(existingByEmail.id);
    return;
  }
  if (!refreshToken) {
    throw new Error(
      "Google did not return a refresh token. Remove Resume Tailor from that Google account and connect again.",
    );
  }
  const created = await prisma.googleConnection.create({
    data: { email, refreshTokenEncrypted: encryptedRefreshToken(refreshToken) },
  });
  await reattachOrphanDocumentStyles(created.id);
}
