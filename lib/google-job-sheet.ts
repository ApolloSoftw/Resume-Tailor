import { sameJobLink, sameJobPlatform } from "@/lib/job-check";

const FOLDER_MIME = "application/vnd.google-apps.folder";
const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const HEADERS = ["DATE", "PLATFORM", "COMPANY APPLICATION LINK", "COMPANY", "ROLE", "JOB PLATFORM LINK"];
const BORDER = { style: "SOLID", width: 1, color: { red: 0, green: 0, blue: 0 } };

export type SheetJobRow = {
  date: string;
  platform: string;
  companyApplicationLink: string;
  company: string;
  role: string;
  jobPlatformLink: string;
};

type DriveFile = { id: string; name: string };

async function googleFetch<T>(token: string, url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => ({}))) as T & { error?: { message?: string } };
  if (!response.ok) {
    throw new Error(payload.error?.message || "Google Drive request failed.");
  }
  return payload;
}

function escapeQuery(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function findChild(token: string, parentId: string, name: string, mimeType: string) {
  const query = [
    `name = '${escapeQuery(name)}'`,
    `mimeType = '${mimeType}'`,
    `'${parentId}' in parents`,
    "trashed = false",
  ].join(" and ");
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("q", query);
  url.searchParams.set("fields", "files(id,name)");
  url.searchParams.set("pageSize", "10");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("includeItemsFromAllDrives", "true");
  const data = await googleFetch<{ files?: DriveFile[] }>(token, url.toString());
  return data.files?.[0] ?? null;
}

async function createFolder(token: string, parentId: string, name: string) {
  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,name");
  return googleFetch<DriveFile>(token, url.toString(), {
    method: "POST",
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [parentId] }),
  });
}

async function ensureFolder(token: string, parentId: string, name: string) {
  const existing = await findChild(token, parentId, name, FOLDER_MIME);
  if (existing) return existing.id;
  const created = await createFolder(token, parentId, name);
  return created.id;
}

async function urlsFolderId(token: string, parentFolderId: string) {
  const parentUrl = new URL(`https://www.googleapis.com/drive/v3/files/${parentFolderId}`);
  parentUrl.searchParams.set("fields", "id,name,mimeType,trashed");
  parentUrl.searchParams.set("supportsAllDrives", "true");
  const parent = await googleFetch<{ mimeType?: string; trashed?: boolean }>(token, parentUrl.toString());
  if (parent.trashed || parent.mimeType !== FOLDER_MIME) {
    throw new Error("The destination folder is no longer available. Choose it again.");
  }
  return ensureFolder(token, parentFolderId, "URLS");
}

async function ensureSheet(token: string, folderId: string, name: string) {
  const existing = await findChild(token, folderId, name, SHEET_MIME);
  if (existing) return existing.id;

  const url = new URL("https://www.googleapis.com/drive/v3/files");
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id");
  const created = await googleFetch<DriveFile>(token, url.toString(), {
    method: "POST",
    body: JSON.stringify({ name, mimeType: SHEET_MIME, parents: [folderId] }),
  });

  await writeHeader(token, created.id);
  await borderSheet(token, created.id, 1);
  return created.id;
}

async function writeHeader(token: string, spreadsheetId: string) {
  await googleFetch(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1:F1?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [HEADERS] }),
    },
  );
}

async function borderSheet(token: string, spreadsheetId: string, rowCount: number) {
  const meta = await googleFetch<{ sheets?: { properties?: { sheetId?: number } }[] }>(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.sheetId`,
  );
  const sheetId = meta.sheets?.[0]?.properties?.sheetId ?? 0;
  await googleFetch(token, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          updateBorders: {
            range: {
              sheetId,
              startRowIndex: 0,
              endRowIndex: Math.max(rowCount, 1),
              startColumnIndex: 0,
              endColumnIndex: HEADERS.length,
            },
            top: BORDER,
            bottom: BORDER,
            left: BORDER,
            right: BORDER,
            innerHorizontal: BORDER,
            innerVertical: BORDER,
          },
        },
      ],
    }),
  });
}

async function sheetHasJob(token: string, spreadsheetId: string, row: SheetJobRow) {
  const data = await googleFetch<{ values?: string[][] }>(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A:F`,
  );
  return (data.values ?? []).slice(1).some((existing) => {
    const platform = existing[1] ?? "";
    const original = existing[2] ?? "";
    const platformKey = existing[5] ?? "";
    if (sameJobLink(original, row.companyApplicationLink)) return true;
    return Boolean(
      row.platform &&
        row.jobPlatformLink &&
        platformKey === row.jobPlatformLink &&
        sameJobPlatform(platform, row.platform),
    );
  });
}

export async function appendProfileJobSheet(
  token: string,
  parentFolderId: string,
  sheetName: string,
  row: SheetJobRow,
) {
  const folderId = await urlsFolderId(token, parentFolderId);
  const spreadsheetId = await ensureSheet(token, folderId, sheetName);
  await writeHeader(token, spreadsheetId);
  const alreadyThere = await sheetHasJob(token, spreadsheetId, row);
  if (!alreadyThere) {
    const url = new URL(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A:F:append`);
    url.searchParams.set("valueInputOption", "USER_ENTERED");
    url.searchParams.set("insertDataOption", "INSERT_ROWS");
    await googleFetch(token, url.toString(), {
      method: "POST",
      body: JSON.stringify({
        values: [[row.date, row.platform, row.companyApplicationLink, row.company, row.role, row.jobPlatformLink]],
      }),
    });
  }
  const filled = await googleFetch<{ values?: string[][] }>(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A:F`,
  );
  await borderSheet(token, spreadsheetId, filled.values?.length ?? 1);
  return spreadsheetId;
}
