export const RESUME_STYLE_NAME_LIMIT = 80;
export const RESUME_STYLE_PREVIEW_LIMIT = 2000;

export function parseResumeStyleInput(body: { name?: unknown; previewPdf?: unknown }) {
  const name = typeof body.name === "string" ? body.name.trim() : "";
  const previewPdf = typeof body.previewPdf === "string" ? body.previewPdf.trim() : "";

  if (!name) return { name, previewPdf, error: "Enter a style name." };
  if (name.length > RESUME_STYLE_NAME_LIMIT) {
    return { name, previewPdf, error: "That style name is too long." };
  }
  if (!previewPdf) return { name, previewPdf, error: "Enter a preview PDF link." };
  if (previewPdf.length > RESUME_STYLE_PREVIEW_LIMIT) {
    return { name, previewPdf, error: "That preview link is too long." };
  }
  if (!isHttpUrl(previewPdf)) {
    return { name, previewPdf, error: "Enter an http or https preview link." };
  }

  return { name, previewPdf, error: null };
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
