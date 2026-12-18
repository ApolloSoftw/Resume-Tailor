export const RESUME_STYLE_NAME_LIMIT = 80;
export const RESUME_STYLE_PDF_LIMIT = 15 * 1024 * 1024;

export function parseResumeStyleName(value: unknown) {
  const name = typeof value === "string" ? value.trim() : "";
  if (!name) return { name, error: "Enter a style name." };
  if (name.length > RESUME_STYLE_NAME_LIMIT) {
    return { name, error: "That style name is too long." };
  }
  return { name, error: null };
}

export function resumeStylePdfName(name: string) {
  return stylePdfName(name, "resume-style");
}

export function coverLetterStylePdfName(name: string) {
  return stylePdfName(name, "cover-letter-style");
}

function stylePdfName(name: string, fallback: string) {
  const cleaned = name.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  const base = cleaned.slice(0, 120) || fallback;
  return `${base}.pdf`;
}

export function isHttpUrl(value: string) {
  if (/\s/.test(value)) return false;
  try {
    const url = new URL(value);
    return (url.protocol === "http:" || url.protocol === "https:") && url.hostname.length > 0;
  } catch {
    return false;
  }
}

export async function readPdfUpload(value: FormDataEntryValue | null, required: boolean) {
  if (!(value instanceof File) || value.size === 0) {
    return { bytes: null, error: required ? "Choose a PDF file." : null };
  }
  const filename = value.name.toLowerCase();
  const typeOk =
    value.type === "application/pdf" ||
    value.type === "application/x-pdf" ||
    filename.endsWith(".pdf");
  if (!typeOk) return { bytes: null, error: "Choose a PDF file." };
  if (value.size > RESUME_STYLE_PDF_LIMIT) return { bytes: null, error: "That PDF is too large." };
  const bytes = Buffer.from(await value.arrayBuffer());
  if (!bytes.subarray(0, 5).toString("utf8").startsWith("%PDF")) {
    return { bytes: null, error: "Choose a PDF file." };
  }
  return { bytes, error: null };
}

export async function readResumeStyleRequest(request: Request, fileRequired: boolean) {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return { name: "", bytes: null, error: "Could not read this upload." };
  }
  const parsed = parseResumeStyleName(form.get("name"));
  if (parsed.error) return { name: parsed.name, bytes: null, error: parsed.error };
  const file = await readPdfUpload(form.get("file"), fileRequired);
  if (file.error) return { name: parsed.name, bytes: null, error: file.error };
  return { name: parsed.name, bytes: file.bytes, error: null };
}

export function resumeStyleJson(style: {
  id: string;
  name: string;
  previewPdf: string;
  driveFileId: string;
  updatedAt: Date;
}) {
  return {
    id: style.id,
    name: style.name,
    previewPdf: style.previewPdf,
    hasFile: Boolean(style.driveFileId),
    updatedAt: style.updatedAt.toISOString(),
  };
}
