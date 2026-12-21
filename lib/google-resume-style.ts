import { accessTokenForConnection } from "@/lib/google-oauth";
import { prisma } from "@/lib/prisma";

const FOLDER_MIME = "application/vnd.google-apps.folder";
const RESUME_STYLE_FOLDER = "Resume Style";
const COVER_LETTER_STYLE_FOLDER = "Cover Letter Style";
const RESUME_FOLDER = "Resume";

export class DriveActionError extends Error {}

type DriveFile = { id: string; name?: string; webViewLink?: string };

type DriveTarget = {
  token: string;
  folderId: string;
  connectionId: string;
};

async function googleJson<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!response.ok) {
    throw new DriveActionError(payload.error?.message || "Google Drive request failed.");
  }
  return payload;
}

function escapeQuery(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function findChild(token: string, parentId: string, name: string) {
  const query = [
    `name = '${escapeQuery(name)}'`,
    `mimeType = '${FOLDER_MIME}'`,
    `'${parentId}' in parents`,
    "trashed = false",
  ].join(" and ");
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,name)");
  url.searchParams.set("pageSize", "10");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  const data = await googleJson<{ files?: DriveFile[] }>(token, url.toString());
  return data.files?.[0] ?? null;
}

async function targetDrive(signer: { id: string; email: string }): Promise<DriveTarget> {
  const account = await prisma.account.findFirst({
    where: {
      OR: [{ id: signer.id }, { email: signer.email.toLowerCase() }],
    },
    include: { googleConnection: true },
  });
  if (!account) {
    throw new DriveActionError("Sign in with an account that has a Google Drive destination.");
  }
  const connection = account.googleConnection;
  const folderId = account.driveFolderId || connection?.folderId || "";
  if (!connection) {
    throw new DriveActionError(`${account.email} has no Google account connected.`);
  }
  if (!folderId) {
    throw new DriveActionError(`${account.email} has no destination folder.`);
  }
  const token = await accessTokenForConnection(connection.refreshTokenEncrypted);
  return { token, folderId, connectionId: connection.id };
}

async function ensureChildFolder(token: string, parentFolderId: string, name: string) {
  const parentUrl = new URL(`https://www.googleapis.com/drive/v3/files/${parentFolderId}`);
  parentUrl.searchParams.set("fields", "id,mimeType,trashed");
  parentUrl.searchParams.set("supportsAllDrives", "true");
  const parent = await googleJson<{ mimeType?: string; trashed?: boolean }>(token, parentUrl.toString());
  if (parent.trashed || parent.mimeType !== FOLDER_MIME) {
    throw new DriveActionError("The destination folder is no longer available. Choose it again.");
  }

  const existing = await findChild(token, parentFolderId, name);
  if (existing) return existing.id;

  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,name");
  const created = await googleJson<DriveFile>(token, url.toString(), {
    method: "POST",
    body: JSON.stringify({
      name,
      mimeType: FOLDER_MIME,
      parents: [parentFolderId],
    }),
  });
  return created.id;
}

async function findFileByName(token: string, parentId: string, name: string) {
  const query = [`name = '${escapeQuery(name)}'`, `'${parentId}' in parents`, "trashed = false"].join(" and ");
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,name,webViewLink)");
  url.searchParams.set("pageSize", "5");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  const data = await googleJson<{ files?: DriveFile[] }>(token, url.toString());
  return data.files?.[0] ?? null;
}

async function uploadPdf(token: string, folderId: string, filename: string, bytes: Buffer) {
  const boundary = `apollo-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ name: filename, parents: [folderId] });
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`,
    ),
    bytes,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const url = new URL("https://www.googleapis.com/upload/drive/v3/files");
  url.searchParams.set("uploadType", "multipart");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,webViewLink");
  const response = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: new Uint8Array(body),
  });
  const payload = (await response.json().catch(() => ({}))) as DriveFile & { error?: { message?: string } };
  if (!response.ok || !payload.id) {
    throw new DriveActionError(payload.error?.message || "Could not upload this PDF to Google Drive.");
  }
  return payload;
}

async function shareAnyone(token: string, fileId: string) {
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${fileId}/permissions`);
  url.searchParams.set("supportsAllDrives", "true");
  try {
    await fetch(url, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ type: "anyone", role: "reader" }),
    });
  } catch {
    return;
  }
}

async function fileLink(token: string, fileId: string, current?: string) {
  if (current) return current;
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${fileId}`);
  url.searchParams.set("fields", "webViewLink");
  url.searchParams.set("supportsAllDrives", "true");
  const file = await googleJson<{ webViewLink?: string }>(token, url.toString());
  return file.webViewLink || `https://drive.google.com/file/d/${fileId}/view`;
}

async function connectionForStyle(connectionId: string) {
  if (!connectionId) return null;
  const connection = await prisma.googleConnection.findUnique({ where: { id: connectionId } });
  if (connection) return connection;
  const connections = await prisma.googleConnection.findMany();
  return connections.length === 1 ? connections[0] : null;
}

async function tokenForConnection(connectionId: string) {
  if (!connectionId) return null;
  const connection = await connectionForStyle(connectionId);
  if (!connection) {
    throw new DriveActionError("This Google account needs to be connected again.");
  }
  return accessTokenForConnection(connection.refreshTokenEncrypted);
}

async function uploadJsonFile(token: string, folderId: string, filename: string, json: string, fileId?: string) {
  const boundary = `apollo-${crypto.randomUUID()}`;
  const metadata = JSON.stringify(
    fileId ? { name: filename, mimeType: "application/json" } : { name: filename, mimeType: "application/json", parents: [folderId] },
  );
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
    ),
    Buffer.from(json, "utf8"),
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const url = fileId
    ? new URL(`https://www.googleapis.com/upload/drive/v3/files/${fileId}`)
    : new URL("https://www.googleapis.com/upload/drive/v3/files");
  url.searchParams.set("uploadType", "multipart");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,webViewLink");
  const response = await fetch(url, {
    method: fileId ? "PATCH" : "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: new Uint8Array(body),
  });
  const payload = (await response.json().catch(() => ({}))) as DriveFile & { error?: { message?: string } };
  if (!response.ok || !payload.id) {
    throw new DriveActionError(payload.error?.message || "Could not save this resume to Google Drive.");
  }
  return payload;
}

async function replacePdf(token: string, fileId: string, bytes: Buffer) {
  const boundary = `apollo-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({ mimeType: "application/pdf" });
  const body = Buffer.concat([
    Buffer.from(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
        `--${boundary}\r\nContent-Type: application/pdf\r\n\r\n`,
    ),
    bytes,
    Buffer.from(`\r\n--${boundary}--`),
  ]);
  const url = new URL(`https://www.googleapis.com/upload/drive/v3/files/${fileId}`);
  url.searchParams.set("uploadType", "multipart");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,webViewLink");
  const response = await fetch(url, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": `multipart/related; boundary=${boundary}`,
    },
    body: new Uint8Array(body),
  });
  const payload = (await response.json().catch(() => ({}))) as DriveFile & { error?: { message?: string } };
  if (!response.ok || !payload.id) {
    throw new DriveActionError(payload.error?.message || "Could not update this PDF on Google Drive.");
  }
  return payload;
}

export async function driveForAccount(accountId: string): Promise<DriveTarget> {
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    include: { googleConnection: true },
  });
  if (!account) throw new DriveActionError("This profile is not held by an account.");
  const connection = account.googleConnection;
  const folderId = account.driveFolderId || connection?.folderId || "";
  if (!connection) throw new DriveActionError(`${account.email} has no Google account connected.`);
  if (!folderId) throw new DriveActionError(`${account.email} has no destination folder.`);
  const token = await accessTokenForConnection(connection.refreshTokenEncrypted);
  return { token, folderId, connectionId: connection.id };
}

export async function uploadResumePdf(accountId: string, filename: string, bytes: Buffer) {
  const target = await driveForAccount(accountId);
  const folderId = await ensureChildFolder(target.token, target.folderId, RESUME_FOLDER);
  const existing = await findFileByName(target.token, folderId, filename);
  const uploaded = existing
    ? await replacePdf(target.token, existing.id, bytes)
    : await uploadPdf(target.token, folderId, filename, bytes);
  if (!existing) await shareAnyone(target.token, uploaded.id);
  const link = await fileLink(target.token, uploaded.id, uploaded.webViewLink || existing?.webViewLink);
  return { fileId: uploaded.id, link, connectionId: target.connectionId };
}

export async function uploadResumeJson(
  signer: { id: string; email: string },
  filename: string,
  json: string,
) {
  const target = await targetDrive(signer);
  const folderId = await ensureChildFolder(target.token, target.folderId, RESUME_FOLDER);
  const existing = await findFileByName(target.token, folderId, filename);
  const uploaded = await uploadJsonFile(target.token, folderId, filename, json, existing?.id);
  if (!existing) await shareAnyone(target.token, uploaded.id);
  const link = await fileLink(target.token, uploaded.id, uploaded.webViewLink || existing?.webViewLink);
  return { fileId: uploaded.id, link, connectionId: target.connectionId };
}

async function uploadStylePdf(
  signer: { id: string; email: string },
  folderName: string,
  filename: string,
  bytes: Buffer,
) {
  const target = await targetDrive(signer);
  const folderId = await ensureChildFolder(target.token, target.folderId, folderName);
  const uploaded = await uploadPdf(target.token, folderId, filename, bytes);
  await shareAnyone(target.token, uploaded.id);
  const link = await fileLink(target.token, uploaded.id, uploaded.webViewLink);
  return { fileId: uploaded.id, link, connectionId: target.connectionId };
}

export async function uploadResumeStylePdf(
  signer: { id: string; email: string },
  filename: string,
  bytes: Buffer,
) {
  return uploadStylePdf(signer, RESUME_STYLE_FOLDER, filename, bytes);
}

export async function uploadCoverLetterStylePdf(
  signer: { id: string; email: string },
  filename: string,
  bytes: Buffer,
) {
  return uploadStylePdf(signer, COVER_LETTER_STYLE_FOLDER, filename, bytes);
}

export async function renameResumeStylePdf(connectionId: string, fileId: string, filename: string) {
  const token = await tokenForConnection(connectionId);
  if (!token || !fileId) return;
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${fileId}`);
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id");
  await googleJson(token, url.toString(), {
    method: "PATCH",
    body: JSON.stringify({ name: filename }),
  });
}

export async function deleteResumeStylePdf(connectionId: string, fileId: string) {
  const token = await tokenForConnection(connectionId);
  if (!token || !fileId) return;
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${fileId}`);
  url.searchParams.set("supportsAllDrives", "true");
  const response = await fetch(url, {
    method: "DELETE",
    headers: { Authorization: `Bearer ${token}` },
  });
  if (response.ok || response.status === 404) return;
  const payload = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
  throw new DriveActionError(payload.error?.message || "Could not remove the previous PDF from Google Drive.");
}

export async function downloadDriveFile(connectionId: string, fileId: string) {
  const token = await tokenForConnection(connectionId);
  if (!token || !fileId) return null;
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${fileId}`);
  url.searchParams.set("alt", "media");
  url.searchParams.set("supportsAllDrives", "true");
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (response.status === 404) return null;
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
    throw new DriveActionError(payload.error?.message || "Could not load this file from Google Drive.");
  }
  return Buffer.from(await response.arrayBuffer());
}

export async function downloadResumeStylePdf(connectionId: string, fileId: string) {
  return downloadDriveFile(connectionId, fileId);
}
