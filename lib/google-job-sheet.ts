import { sameJobLink, sameJobPlatform } from "@/lib/job-check";

const FOLDER_MIME = "application/vnd.google-apps.folder";
const SHEET_MIME = "application/vnd.google-apps.spreadsheet";
const HEADERS = ["DATE", "NO", "PLATFORM", "COMPANY APPLICATION LINK", "COMPANY", "ROLE", "JOB PLATFORM LINK"];
const LAST_COLUMN = String.fromCharCode("A".charCodeAt(0) + HEADERS.length - 1);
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

async function findUrlsFolderId(token: string, parentFolderId: string) {
  const existing = await findChild(token, parentFolderId, "URLS", FOLDER_MIME);
  return existing?.id ?? null;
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

async function renameDriveFile(token: string, fileId: string, name: string) {
  const url = new URL(`https://www.googleapis.com/drive/v3/files/${fileId}`);
  url.searchParams.set("supportsAllDrives", "true");
  url.searchParams.set("fields", "id,name");
  return googleFetch<DriveFile>(token, url.toString(), {
    method: "PATCH",
    body: JSON.stringify({ name }),
  });
}

async function ensureSheet(token: string, folderId: string, name: string, previousNames: string[] = []) {
  const existing = await findChild(token, folderId, name, SHEET_MIME);
  if (existing) return existing.id;

  for (const previousName of previousNames) {
    if (!previousName || previousName === name) continue;
    const previous = await findChild(token, folderId, previousName, SHEET_MIME);
    if (!previous) continue;
    await renameDriveFile(token, previous.id, name);
    return previous.id;
  }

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

async function writeSheetRows(token: string, spreadsheetId: string, rows: string[][], previousLength: number) {
  await ensureSheetRows(token, spreadsheetId, Math.max(rows.length, previousLength, 1));
  await googleFetch(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1:${LAST_COLUMN}${Math.max(rows.length, 1)}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      body: JSON.stringify({ values: rows }),
    },
  );
  if (previousLength > rows.length) {
    await googleFetch(
      token,
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A${rows.length + 1}:${LAST_COLUMN}${previousLength}:clear`,
      { method: "POST", body: JSON.stringify({}) },
    );
  }
}

async function sheetProperties(token: string, spreadsheetId: string) {
  const meta = await googleFetch<{ sheets?: { properties?: { sheetId?: number; gridProperties?: { rowCount?: number } } }[] }>(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}?fields=sheets.properties.sheetId,sheets.properties.gridProperties.rowCount`,
  );
  return {
    sheetId: meta.sheets?.[0]?.properties?.sheetId ?? 0,
    rowCount: meta.sheets?.[0]?.properties?.gridProperties?.rowCount ?? 0,
  };
}

async function ensureSheetRows(token: string, spreadsheetId: string, neededRows: number) {
  const { sheetId, rowCount } = await sheetProperties(token, spreadsheetId);
  const needed = Math.max(neededRows, 1);
  if (rowCount >= needed) return;
  await googleFetch(token, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          appendDimension: {
            sheetId,
            dimension: "ROWS",
            length: needed - rowCount,
          },
        },
      ],
    }),
  });
}

async function trimSheetRows(token: string, spreadsheetId: string, keepRows: number) {
  const { sheetId, rowCount } = await sheetProperties(token, spreadsheetId);
  const keep = Math.max(keepRows, 1);
  if (rowCount <= keep) return;
  await googleFetch(token, `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}:batchUpdate`, {
    method: "POST",
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId,
              dimension: "ROWS",
              startIndex: keep,
              endIndex: rowCount,
            },
          },
        },
      ],
    }),
  });
}

async function writeHeader(token: string, spreadsheetId: string) {
  await ensureSheetRows(token, spreadsheetId, 1);
  await googleFetch(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A1:${LAST_COLUMN}1?valueInputOption=RAW`,
    {
      method: "PUT",
      body: JSON.stringify({ values: [HEADERS] }),
    },
  );
}

async function borderSheet(token: string, spreadsheetId: string, rowCount: number) {
  const { sheetId } = await sheetProperties(token, spreadsheetId);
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

export function rowsWithDailyNumbers(values: string[][]) {
  const header = values[0] ?? [];
  if (header[1] === "NO") {
    const rows = compactSheetRows(values.length ? values : [HEADERS]);
    return { rows, changed: rows.length !== values.length };
  }
  const counts = new Map<string, number>();
  const rows: string[][] = [HEADERS];
  for (const existing of values.slice(1)) {
    if (existing.every((cell) => !String(cell ?? "").trim())) continue;
    const date = existing[0] ?? "";
    const no = (counts.get(date) ?? 0) + 1;
    counts.set(date, no);
    rows.push([
      date,
      String(no),
      existing[1] ?? "",
      existing[2] ?? "",
      existing[3] ?? "",
      existing[4] ?? "",
      existing[5] ?? "",
    ]);
  }
  return { rows, changed: true };
}

export function compactSheetRows(values: string[][]) {
  const header = values[0]?.some((cell) => String(cell ?? "").trim()) ? values[0] : HEADERS;
  const rows = [header];
  for (const row of values.slice(1)) {
    if (row.some((cell) => String(cell ?? "").trim())) rows.push(row);
  }
  return rows;
}

export function nextDailyNo(values: string[][], date: string) {
  let max = 0;
  for (const existing of values.slice(1)) {
    if ((existing[0] ?? "") !== date) continue;
    const no = Number(existing[1]);
    if (Number.isFinite(no) && no > max) max = no;
  }
  return max + 1;
}

function sheetHasJob(values: string[][], row: SheetJobRow) {
  return values.slice(1).some((existing) => {
    const platform = existing[2] ?? "";
    const original = existing[3] ?? "";
    const platformKey = existing[6] ?? "";
    if (sameJobLink(original, row.companyApplicationLink)) return true;
    return Boolean(
      row.platform &&
        row.jobPlatformLink &&
        platformKey === row.jobPlatformLink &&
        sameJobPlatform(platform, row.platform),
    );
  });
}

export function profileSheetUrl(spreadsheetId: string) {
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`;
}

export async function ensureProfileJobSheet(
  token: string,
  parentFolderId: string,
  sheetName: string,
  previousNames: string[] = [],
) {
  const folderId = await urlsFolderId(token, parentFolderId);
  return ensureSheet(token, folderId, sheetName, previousNames);
}

export async function findProfileJobSheet(
  token: string,
  parentFolderId: string,
  sheetName: string,
  previousNames: string[] = [],
) {
  const folderId = await findUrlsFolderId(token, parentFolderId);
  if (!folderId) return null;
  const names = [sheetName, ...previousNames].filter((name, index, all) => name && all.indexOf(name) === index);
  for (const name of names) {
    const existing = await findChild(token, folderId, name, SHEET_MIME);
    if (existing) return existing.id;
  }
  return null;
}

export async function appendProfileJobSheet(
  token: string,
  parentFolderId: string,
  sheetName: string,
  row: SheetJobRow,
  previousNames: string[] = [],
) {
  const folderId = await urlsFolderId(token, parentFolderId);
  const spreadsheetId = await ensureSheet(token, folderId, sheetName, previousNames);
  const current = await googleFetch<{ values?: string[][] }>(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A:${LAST_COLUMN}`,
  );
  const previousLength = current.values?.length ?? 0;
  const migrated = rowsWithDailyNumbers(current.values ?? []);
  const rows = compactSheetRows(migrated.rows);
  if (migrated.changed || rows.length !== previousLength) {
    await writeSheetRows(token, spreadsheetId, rows, previousLength);
  }
  const alreadyThere = sheetHasJob(rows, row);
  if (!alreadyThere) {
    const nextRow = rows.length + 1;
    await ensureSheetRows(token, spreadsheetId, nextRow);
    await googleFetch(
      token,
      `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A${nextRow}:${LAST_COLUMN}${nextRow}?valueInputOption=USER_ENTERED`,
      {
        method: "PUT",
        body: JSON.stringify({
          values: [[
            row.date,
            nextDailyNo(rows, row.date),
            row.platform,
            row.companyApplicationLink,
            row.company,
            row.role,
            row.jobPlatformLink,
          ]],
        }),
      },
    );
  }
  const filled = await googleFetch<{ values?: string[][] }>(
    token,
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/A:${LAST_COLUMN}`,
  );
  const filledRows = compactSheetRows(filled.values ?? []);
  if (filledRows.length !== (filled.values?.length ?? 0)) {
    await writeSheetRows(token, spreadsheetId, filledRows, filled.values?.length ?? 0);
  }
  await trimSheetRows(token, spreadsheetId, filledRows.length);
  await ensureSheetRows(token, spreadsheetId, filledRows.length);
  await borderSheet(token, spreadsheetId, filledRows.length);
  return spreadsheetId;
}
