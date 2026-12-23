import { downloadDriveFile } from "@/lib/google-resume-style";
import { analyzeStylePdf, type StyleKind, type StyleSpec } from "@/lib/pdf-style/analyze";
import { readStyleConfig, toStyleConfig } from "@/lib/pdf-style/config";
import { prisma } from "@/lib/prisma";
import type { Prisma } from "@prisma/client";

export type StoredStyle = {
  id: string;
  driveFileId: string;
  googleConnectionId: string;
  styleConfig: unknown;
};

export function styleConfigData(spec: StyleSpec) {
  return toStyleConfig(spec) as unknown as Prisma.InputJsonValue;
}

/** Keeps the configuration read from an older upload, unless its file was replaced meanwhile. */
async function saveStyleConfig(kind: StyleKind, style: StoredStyle, spec: StyleSpec) {
  const args = { where: { id: style.id, driveFileId: style.driveFileId }, data: { styleConfig: styleConfigData(spec) } };
  await (kind === "resume" ? prisma.resumeStyle.updateMany(args) : prisma.coverLetterStyle.updateMany(args));
}

/**
 * The formatting rules of a style. Styles saved before configurations existed are read from
 * their Drive PDF once, and the result is stored for later downloads.
 */
export async function loadStyleSpec(kind: StyleKind, style: StoredStyle) {
  const label = kind === "resume" ? "resume" : "cover letter";
  const saved = readStyleConfig(style.styleConfig, kind);
  if (saved) return { spec: saved };
  const bytes = await downloadDriveFile(style.googleConnectionId, style.driveFileId);
  if (!bytes) return { error: `The selected ${label} style could not be loaded.`, status: 502 as const };
  const analysis = await analyzeStylePdf(kind, bytes);
  if ("error" in analysis) return { error: `The ${label} style could not be read. ${analysis.error}`, status: 400 as const };
  await saveStyleConfig(kind, style, analysis.spec).catch((error) => console.error("Could not save the style configuration", error));
  return { spec: analysis.spec };
}
