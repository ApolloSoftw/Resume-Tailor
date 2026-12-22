import { existsSync, readdirSync, readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";

export type ResumeDocument = {
  name: string;
  headline: string;
  contact: { email: string; phone: string; location: string; linkedin: string };
  summary: string;
  technicalSkills: string[];
  experience: Array<{
    role: string;
    company: string;
    location: string;
    startDate: string;
    endDate: string;
    highlights: string[];
  }>;
  education: Array<{
    university: string;
    degree: string;
    major: string;
    startDate: string;
    endDate: string;
  }>;
};

type ResumeTheme = {
  font: "sans" | "serif";
  nameSize: number;
  nameColor: string;
  headlineSize: number;
  contactSize: number;
  mutedColor: string;
  headingSize: number;
  headingColor: string;
  bodySize: number;
  bodyColor: string;
  headerAlign: "left" | "center";
  headerRuleColor: string;
  headerRuleWidth: number;
  sectionRuleColor: string | null;
  sectionRuleWidth: number;
  titles: { summary: string; skills: string; experience: string; education: string };
};

type TextLine = { text: string; size: number; y: number; left: number; right: number };
type Matrix = [number, number, number, number, number, number];

const OP_NAME = new Map<number, string>(Object.entries(OPS).map(([name, code]) => [code as number, name]));

const DEFAULT_THEME: ResumeTheme = {
  font: "sans",
  nameSize: 22,
  nameColor: "#111111",
  headlineSize: 12,
  contactSize: 11,
  mutedColor: "#4b5563",
  headingSize: 13,
  headingColor: "#111111",
  bodySize: 11,
  bodyColor: "#111111",
  headerAlign: "left",
  headerRuleColor: "#111111",
  headerRuleWidth: 1,
  sectionRuleColor: null,
  sectionRuleWidth: 0,
  titles: {
    summary: "Professional Summary",
    skills: "Technical Skills",
    experience: "Professional Experience",
    education: "Education",
  },
};

export function resumeDownloadName(profileName: string) {
  const cleaned = profileName.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${cleaned || "Profile"}-Resume.pdf`;
}

export function coverLetterDownloadName(profileName: string) {
  const cleaned = profileName.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim();
  return `${cleaned || "Profile"}-Cover-Letter.pdf`;
}

export type CoverLetterDocument = {
  company: string;
  role: string;
  greeting: string;
  paragraphs: string[];
  closing: string;
};

export type CoverLetterProfile = {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedin: string;
};

export function parseCoverLetterJson(raw: string): CoverLetterDocument | null {
  let data: unknown;
  try {
    data = JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/, "").trim());
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const paragraphs = stringList(record.paragraphs);
  if (paragraphs.length === 0) return null;
  return {
    company: text(record.company),
    role: text(record.role),
    greeting: text(record.greeting) || "Dear Hiring Manager,",
    paragraphs,
    closing: text(record.closing) || "Sincerely,",
  };
}

export function contentDisposition(filename: string) {
  const ascii = filename.replace(/[^\x20-\x7E]/g, "").replace(/"/g, "") || "Resume.pdf";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(filename)}`;
}

export function driveFileId(link: string) {
  return /\/file\/d\/([^/]+)/.exec(link)?.[1] || /[?&]id=([^&]+)/.exec(link)?.[1] || "";
}

export function parseResumeJson(raw: string): ResumeDocument | null {
  let data: unknown;
  try {
    data = JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/, "").trim());
  } catch {
    return null;
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const contact = asRecord(record.contact);
  return {
    name: text(record.name),
    headline: text(record.headline),
    contact: {
      email: text(contact?.email),
      phone: text(contact?.phone),
      location: text(contact?.location),
      linkedin: text(contact?.linkedin),
    },
    summary: text(record.summary),
    technicalSkills: stringList(record.technicalSkills),
    experience: objectList(record.experience).map((item) => ({
      role: text(item.role),
      company: text(item.company),
      location: text(item.location),
      startDate: text(item.startDate),
      endDate: text(item.endDate),
      highlights: stringList(item.highlights),
    })),
    education: objectList(record.education).map((item) => ({
      university: text(item.university),
      degree: text(item.degree),
      major: text(item.major),
      startDate: text(item.startDate),
      endDate: text(item.endDate),
    })),
  };
}

export async function buildTailoredResumePdf(json: string, stylePdf: Buffer, profileName: string) {
  const resume = parseResumeJson(json);
  if (!resume) return { error: "The saved resume could not be read." };
  if (!resume.name) resume.name = profileName;
  const theme = await extractResumeTheme(stylePdf);
  const pdf = await renderResumePdf(resumeHtml(resume, theme));
  return { pdf, filename: resumeDownloadName(profileName) };
}

export async function buildCoverLetterPdf(
  json: string,
  stylePdf: Buffer,
  profile: CoverLetterProfile,
  dateLabel: string,
) {
  const letter = parseCoverLetterJson(json);
  if (!letter) return { error: "The saved cover letter could not be read." };
  const theme = await extractResumeTheme(stylePdf);
  const pdf = await renderResumePdf(coverLetterHtml(letter, profile, dateLabel, theme));
  return { pdf, filename: coverLetterDownloadName(profile.name) };
}

async function extractResumeTheme(bytes: Buffer): Promise<ResumeTheme> {
  const loadingTask = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true });
  try {
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const content = await page.getTextContent();
    const operators = await page.getOperatorList();
    const viewport = page.getViewport({ scale: 1 });
    const lines = textLines(content.items);
    const paint = paintFromOperators(operators.fnArray, operators.argsArray);
    if (lines.length === 0) return { ...DEFAULT_THEME, font: fontKind(bytes) };

    const name = lines.reduce((best, line) => (line.size > best.size ? line : best));
    const nameColor = colorNear(paint.colors, name.y) ?? DEFAULT_THEME.nameColor;
    const below = lines.filter((line) => line.y < name.y - 1);
    const headline = below.find((line) => !isBullet(line.text) && !isContact(line.text) && !isSectionTitle(line.text)) ?? null;
    const afterHeadline = headline ? below.filter((line) => line.y < headline.y) : below;
    const contact =
      afterHeadline.find((line) => isContact(line.text)) ??
      afterHeadline.find((line) => !isBullet(line.text) && !isSectionTitle(line.text)) ??
      null;
    const headerBottom = contact?.y ?? headline?.y ?? name.y;
    const headings = below.filter((line) => {
      if (line.y >= headerBottom - 1 || isBullet(line.text) || isContact(line.text) || line.text.length > 42) return false;
      const color = colorNear(paint.colors, line.y);
      return isSectionTitle(line.text) || (line.size <= name.size && color?.toLowerCase() === nameColor.toLowerCase());
    });
    const sectionHeadings = headings.filter((line) => isSectionTitle(line.text));
    const titleLines = sectionHeadings.length > 0 ? sectionHeadings : headings;
    const heading = titleLines[0];
    const bodyLines = lines.filter((line) => line !== name && line !== headline && line !== contact && !headings.includes(line) && !isBullet(line.text));
    const muted = ((headline && colorNear(paint.colors, headline.y)) || (contact && colorNear(paint.colors, contact.y))) || DEFAULT_THEME.mutedColor;
    const bodySize = mode(bodyLines.map((line) => line.size)) || DEFAULT_THEME.bodySize;
    const bodyColors = bodyLines
      .map((line) => colorNear(paint.colors, line.y))
      .filter((color): color is string => typeof color === "string");
    const distinctBody = bodyColors.filter((color) => color.toLowerCase() !== nameColor.toLowerCase());
    const bodyColor = mode(distinctBody.length > 0 ? distinctBody : bodyColors) || nameColor;
    const rules = [...paint.rules].sort((a, b) => b.y - a.y);
    const headerRule = rules.find((rule) => rule.y < name.y + 8) ?? rules[0];
    const sectionRule = rules.find((rule) => headerRule && rule !== headerRule && (rule.width < headerRule.width - 0.2 || rule.color !== headerRule.color));
    const headingColor = (heading && colorNear(paint.colors, heading.y)) || nameColor;

    const theme = {
      font: fontKind(bytes),
      nameSize: clamp(name.size, 11, 36),
      nameColor,
      headlineSize: clamp(headline?.size ?? 12, 9, 16),
      contactSize: clamp(contact?.size ?? headline?.size ?? 11, 8, 14),
      mutedColor: muted,
      headingSize: clamp(heading?.size ?? 13, 9, 18),
      headingColor,
      bodySize: clamp(bodySize, 8, 13),
      bodyColor,
      headerAlign: headerCentered(name, viewport.width) ? "center" as const : "left" as const,
      headerRuleColor: headerRule?.color ?? nameColor,
      headerRuleWidth: headerRule ? clamp(headerRule.width, 0.4, 3) : 0,
      sectionRuleColor: sectionRule?.color ?? null,
      sectionRuleWidth: sectionRule ? clamp(sectionRule.width, 0.3, 2) : 0,
      titles: sectionTitles(titleLines.map((line) => line.text)),
    };
    return theme;
  } catch {
    return { ...DEFAULT_THEME, font: fontKind(bytes) };
  } finally {
    await loadingTask.destroy().catch(() => undefined);
  }
}

function textLines(items: unknown[]) {
  const rows = new Map<number, { parts: Array<{ x: number; right: number; str: string }>; size: number; y: number }>();
  for (const item of items) {
    if (!item || typeof item !== "object" || !("str" in item) || !("transform" in item)) continue;
    const textItem = item as { str: string; transform: number[]; width?: number };
    if (!textItem.str.trim()) continue;
    const y = Math.round(textItem.transform[5]);
    const size = Math.round(Math.hypot(textItem.transform[2], textItem.transform[3]) * 10) / 10;
    const row = rows.get(y) ?? { parts: [], size, y };
    const x = textItem.transform[4];
    row.parts.push({ x, right: x + (textItem.width ?? 0), str: textItem.str });
    row.size = Math.max(row.size, size);
    rows.set(y, row);
  }
  return [...rows.values()]
    .map((row) => {
      const parts = row.parts.sort((a, b) => a.x - b.x);
      return {
        text: parts
          .map((part) => part.str)
          .join("")
          .replace(/\s+/g, " ")
          .trim(),
        size: row.size,
        y: row.y,
        left: parts[0]?.x ?? 0,
        right: parts[parts.length - 1]?.right ?? 0,
      };
    })
    .filter((line) => line.text)
    .sort((a, b) => b.y - a.y);
}

function paintFromOperators(fnArray: number[], argsArray: unknown[]) {
  const colors = new Map<number, string>();
  const rules: Array<{ y: number; color: string; width: number }> = [];
  const stack: Array<{ ctm: Matrix; text: Matrix; line: Matrix; leading: number; fill: string; stroke: string; lineWidth: number }> = [];
  let ctm: Matrix = [1, 0, 0, 1, 0, 0];
  let text: Matrix = [1, 0, 0, 1, 0, 0];
  let line: Matrix = [1, 0, 0, 1, 0, 0];
  let leading = 0;
  let fill = "#000000";
  let stroke = "#000000";
  let lineWidth = 1;
  const moveText = (tx: number, ty: number) => {
    line = multiply(line, [1, 0, 0, 1, tx, ty]);
    text = line.slice() as Matrix;
  };
  for (let index = 0; index < fnArray.length; index += 1) {
    const name = OP_NAME.get(fnArray[index]) ?? "";
    const args = argsArray[index];
    if (name === "save") {
      stack.push({ ctm: ctm.slice() as Matrix, text: text.slice() as Matrix, line: line.slice() as Matrix, leading, fill, stroke, lineWidth });
    } else if (name === "restore") {
      const previous = stack.pop();
      if (previous) ({ ctm, text, line, leading, fill, stroke, lineWidth } = previous);
    } else if (name === "transform") {
      const matrix = matrixOf(args);
      if (matrix) ctm = multiply(matrix, ctm);
    } else if (name === "beginText") {
      text = [1, 0, 0, 1, 0, 0];
      line = [1, 0, 0, 1, 0, 0];
    } else if (name === "setTextMatrix") {
      const matrix = matrixOf(Array.isArray(args) ? args[0] : args);
      if (matrix) {
        text = matrix;
        line = matrix.slice() as Matrix;
      }
    } else if (name === "moveText" && Array.isArray(args) && typeof args[0] === "number" && typeof args[1] === "number") {
      moveText(args[0], args[1]);
    } else if (name === "setLeadingMoveText" && Array.isArray(args) && typeof args[0] === "number" && typeof args[1] === "number") {
      leading = -args[1];
      moveText(args[0], args[1]);
    } else if (name === "setLeading" && Array.isArray(args) && typeof args[0] === "number") {
      leading = args[0];
    } else if (name === "nextLine") {
      moveText(0, -leading);
    } else if (name === "setFillRGBColor") {
      const color = cssColor(args);
      if (color) fill = color;
    } else if (name === "setStrokeRGBColor") {
      const color = cssColor(args);
      if (color) stroke = color;
    } else if (name === "setLineWidth" && Array.isArray(args) && typeof args[0] === "number") {
      lineWidth = args[0];
    } else if (name === "showText") {
      const y = Math.round(applyMatrix(ctm, text[4], text[5]).y);
      if (!colors.has(y)) colors.set(y, fill);
    } else if (name === "constructPath") {
      const rule = horizontalRule(args, ctm);
      if (rule && !rules.some((item) => Math.abs(item.y - rule.y) <= 1)) {
        rules.push({ y: rule.y, color: stroke, width: lineWidth });
      }
    }
  }
  return { colors, rules };
}

function matrixOf(value: unknown): Matrix | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<number, unknown>;
  const matrix = [0, 1, 2, 3, 4, 5].map((key) => source[key]);
  return matrix.every((part) => typeof part === "number") ? (matrix as Matrix) : null;
}

function multiply(left: Matrix, right: Matrix): Matrix {
  return [
    left[0] * right[0] + left[2] * right[1],
    left[1] * right[0] + left[3] * right[1],
    left[0] * right[2] + left[2] * right[3],
    left[1] * right[2] + left[3] * right[3],
    left[0] * right[4] + left[2] * right[5] + left[4],
    left[1] * right[4] + left[3] * right[5] + left[5],
  ];
}

function applyMatrix(matrix: Matrix, x: number, y: number) {
  return {
    x: matrix[0] * x + matrix[2] * y + matrix[4],
    y: matrix[1] * x + matrix[3] * y + matrix[5],
  };
}

function horizontalRule(args: unknown, ctm: Matrix) {
  if (!Array.isArray(args) || !args[2] || typeof args[2] !== "object") return null;
  const box = args[2] as Record<number, unknown>;
  if (![box[0], box[1], box[2], box[3]].every((part) => typeof part === "number")) return null;
  const left = box[0] as number;
  const bottom = box[1] as number;
  const right = box[2] as number;
  const top = box[3] as number;
  const start = applyMatrix(ctm, left, bottom);
  const end = applyMatrix(ctm, right, top);
  const width = Math.abs(end.x - start.x);
  const height = Math.abs(end.y - start.y);
  if (width < 80 || height > 4) return null;
  return { y: Math.round((start.y + end.y) / 2) };
}

function headerCentered(line: TextLine, pageWidth: number) {
  const middle = (line.left + line.right) / 2;
  return Math.abs(middle - pageWidth / 2) <= pageWidth * 0.06 && line.left > pageWidth * 0.16;
}

function isBullet(text: string) {
  return /^[•●○▪◦‣∙·\-–*]/.test(text);
}

function isContact(text: string) {
  return /@|linkedin\.com|https?:\/\//i.test(text) || /(?:\+?\d[\d().\s-]{7,}\d)/.test(text);
}

function isSectionTitle(text: string) {
  return text.length <= 42 && /summary|profile|objective|skills?|experience|employment|history|education|achievements?|projects?|certifications?/i.test(text);
}

function cssColor(value: unknown): string | null {
  if (Array.isArray(value)) {
    if (value.length === 1) return cssColor(value[0]);
    if (value.length >= 3 && value.slice(0, 3).every((part) => typeof part === "number")) {
      const parts = value.slice(0, 3).map((part) => {
        const channel = part as number;
        return Math.max(0, Math.min(255, Math.round(channel <= 1 ? channel * 255 : channel)));
      });
      return `#${parts.map((part) => part.toString(16).padStart(2, "0")).join("")}`;
    }
  }
  if (typeof value === "string" && /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return value.toLowerCase();
  return null;
}

function colorNear(colors: Map<number, string>, y: number) {
  let best: { color: string; distance: number } | null = null;
  for (const [key, value] of colors) {
    const distance = Math.abs(key - y);
    if (distance <= 8 && (!best || distance < best.distance)) best = { color: value, distance };
  }
  return best?.color ?? null;
}

function fontKind(bytes: Buffer): "sans" | "serif" {
  const names = [...bytes.toString("latin1").matchAll(/\/BaseFont\s*\/([^\s[\]<>]+)/g)].map((match) =>
    match[1].replace(/^[A-Z]{6}\+/, ""),
  );
  const specific = names.filter((name) => !/helvetica|arial/i.test(name));
  const joined = (specific.length > 0 ? specific : names).join(" ");
  if (/caladea|cambria|times|georgia|garamond|palatino|liberation.?serif|noto.?serif|merriweather|source.?serif/i.test(joined)) {
    return "serif";
  }
  return "sans";
}

function sectionTitles(headings: string[]) {
  const titles = { ...DEFAULT_THEME.titles };
  for (const heading of headings) {
    if (/skill/i.test(heading)) titles.skills = heading;
    else if (/educat/i.test(heading)) titles.education = heading;
    else if (/experience|employment|history/i.test(heading)) titles.experience = heading;
    else if (/summary|profile|objective/i.test(heading)) titles.summary = heading;
  }
  return titles;
}

function resumeHtml(resume: ResumeDocument, theme: ResumeTheme) {
  const contact = [withoutZipcode(resume.contact.location), resume.contact.email, resume.contact.phone, resume.contact.linkedin]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" | ");
  const sections = [
    resume.summary.trim()
      ? section(theme.titles.summary, `<p>${emphasizeSkills(resume.summary.trim(), resume.technicalSkills)}</p>`)
      : "",
    resume.technicalSkills.length
      ? section(theme.titles.skills, `<ul>${resume.technicalSkills.map((skill) => `<li>${emphasizeSkills(skill, [])}</li>`).join("")}</ul>`)
      : "",
    resume.experience.length
      ? section(
          theme.titles.experience,
          resume.experience
            .map((job) => {
              const title = [job.company, job.role].filter(Boolean).join(" | ");
              const when = [job.startDate, job.endDate].filter(Boolean).join(" – ");
              const meta = [when, job.location].filter(Boolean).join(" · ");
              const bullets = job.highlights
                .map((item) => item.replace(/^[\s•\-–]+/, "").trim())
                .filter(Boolean)
                .map((item) => `<li>${emphasizeSkills(item, resume.technicalSkills)}</li>`)
                .join("");
              return `<div class="job">${title ? `<p class="role">${esc(title)}</p>` : ""}${meta ? `<p class="meta">${esc(meta)}</p>` : ""}${bullets ? `<ul>${bullets}</ul>` : ""}</div>`;
            })
            .join(""),
        )
      : "",
    resume.education.length
      ? section(
          theme.titles.education,
          resume.education
            .map((school) => {
              const credential = [school.degree, school.major].filter(Boolean).join(" ");
              const line = [credential, school.university].filter(Boolean).join(" — ");
              const when = [school.startDate, school.endDate].filter(Boolean).join(" – ");
              return `<p>${esc(line || school.university)}</p>${when ? `<p class="meta">${esc(when)}</p>` : ""}`;
            })
            .join(""),
        )
      : "",
  ].filter(Boolean);

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
${fontCss(theme.font)}
@page { size: letter; }
html, body { margin: 0; padding: 0; background: #fff; color: ${theme.bodyColor}; font-family: ${fontStack(theme.font)}; font-size: ${theme.bodySize}pt; line-height: 1.35; }
h1 { margin: 0; color: ${theme.nameColor}; font-size: ${theme.nameSize}pt; font-weight: 700; line-height: 1.15; text-align: ${theme.headerAlign}; }
.headline { margin: 2pt 0 0; color: ${theme.mutedColor}; font-size: ${theme.headlineSize}pt; text-align: ${theme.headerAlign}; }
.contact { margin: 1pt 0 0; color: ${theme.mutedColor}; font-size: ${theme.contactSize}pt; text-align: ${theme.headerAlign}; }
.rule { border: 0; border-top: ${theme.headerRuleWidth}pt solid ${theme.headerRuleColor}; margin: 8pt 0 2pt; }
h2 { margin: 12pt 0 4pt; color: ${theme.headingColor}; font-size: ${theme.headingSize}pt; font-weight: 700; line-height: 1.2; ${theme.sectionRuleColor ? `border-bottom: ${theme.sectionRuleWidth}pt solid ${theme.sectionRuleColor}; padding-bottom: 2pt;` : ""} }
p { margin: 0 0 2pt; }
ul { margin: 2pt 0 0; padding-left: 14pt; }
li { margin: 0 0 2pt; }
.job { margin-top: 8pt; }
.role, strong { font-weight: 700; }
.meta { color: ${theme.mutedColor}; font-style: italic; }
</style>
</head>
<body>
<h1>${emphasizeSkills(resume.name, [])}</h1>
${resume.headline ? `<p class="headline">${emphasizeSkills(resume.headline, [])}</p>` : ""}
${contact ? `<p class="contact">${esc(contact)}</p>` : ""}
${theme.headerRuleWidth > 0 ? `<hr class="rule" />` : ""}
${sections.join("\n")}
</body>
</html>`;
}

function section(title: string, body: string) {
  return `<section><h2>${esc(title)}</h2>${body}</section>`;
}

function coverLetterClosing(closing: string, name: string) {
  const signature = name.trim();
  const escaped = signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const lines = closing
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => (signature ? line.replace(new RegExp(`(?:[,\\s]+)?${escaped}\\s*$`, "i"), "").trim() : line))
    .filter(Boolean);
  const closingHtml = lines.map((line) => `<p>${emphasizeSkills(line, [])}</p>`).join("");
  const signatureHtml = signature ? `<p>${emphasizeSkills(signature, [])}</p>` : "";
  return `${closingHtml}${signatureHtml}`;
}

function coverLetterHtml(letter: CoverLetterDocument, profile: CoverLetterProfile, dateLabel: string, theme: ResumeTheme) {
  const contact = [withoutZipcode(profile.location), profile.email, profile.phone, profile.linkedin]
    .map((part) => part.trim())
    .filter(Boolean)
    .join(" | ");
  const recipient = [letter.company, letter.role]
    .filter(Boolean)
    .map((part) => `<p>${emphasizeSkills(part, [])}</p>`)
    .join("");
  const paragraphs = letter.paragraphs.map((paragraph) => `<p class="letter">${emphasizeSkills(paragraph, [])}</p>`).join("");
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
${fontCss(theme.font)}
@page { size: letter; }
html, body { margin: 0; padding: 0; background: #fff; color: ${theme.bodyColor}; font-family: ${fontStack(theme.font)}; font-size: ${theme.bodySize}pt; line-height: 1.4; }
h1 { margin: 0; color: ${theme.nameColor}; font-size: ${theme.nameSize}pt; font-weight: 700; line-height: 1.15; text-align: ${theme.headerAlign}; }
.contact { margin: 1pt 0 0; color: ${theme.mutedColor}; font-size: ${theme.contactSize}pt; text-align: ${theme.headerAlign}; }
.rule { border: 0; border-top: ${theme.headerRuleWidth}pt solid ${theme.headerRuleColor}; margin: 8pt 0 12pt; }
p { margin: 0 0 8pt; }
.meta { color: ${theme.mutedColor}; }
.letter { margin: 0 0 10pt; }
strong { font-weight: 700; }
</style>
</head>
<body>
<h1>${emphasizeSkills(profile.name, [])}</h1>
${contact ? `<p class="contact">${esc(contact)}</p>` : ""}
${theme.headerRuleWidth > 0 ? `<hr class="rule" />` : ""}
${dateLabel ? `<p class="meta">${esc(dateLabel)}</p>` : ""}
${recipient}
<p>${emphasizeSkills(letter.greeting, [])}</p>
${paragraphs}
${coverLetterClosing(letter.closing, profile.name)}
</body>
</html>`;
}

const fontCssCache = new Map<string, string>();

function fontCss(font: "sans" | "serif") {
  const cached = fontCssCache.get(font);
  if (cached) return cached;
  const family = font === "sans" ? "Carlito" : "Caladea";
  const files = [
    [`${family}-Regular.ttf`, 400, "normal"],
    [`${family}-Bold.ttf`, 700, "normal"],
    [`${family}-Italic.ttf`, 400, "italic"],
  ] as const;
  const css = files
    .map(([file, weight, style]) => {
      const bytes = readFileSync(path.join(process.cwd(), "assets", "fonts", file));
      return `@font-face { font-family: "${family}"; src: url(data:font/ttf;base64,${bytes.toString("base64")}) format("truetype"); font-weight: ${weight}; font-style: ${style}; }`;
    })
    .join("\n");
  fontCssCache.set(font, css);
  return css;
}

function fontStack(font: "sans" | "serif") {
  return font === "serif"
    ? 'Caladea, Cambria, "Liberation Serif", Georgia, serif'
    : 'Carlito, Calibri, "Liberation Sans", Arial, sans-serif';
}

async function renderResumePdf(html: string) {
  const playwright = await import("playwright");
  const browser = await launchBrowser(playwright.chromium);
  try {
    const page = await browser.newPage();
    await page.setContent(html, { waitUntil: "load" });
    const pdf = await page.pdf({
      format: "Letter",
      printBackground: true,
      margin: { top: "0.68in", right: "0.68in", bottom: "0.64in", left: "0.68in" },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

async function launchBrowser(chromium: {
  launch: (options: { headless: boolean; executablePath?: string }) => Promise<Awaited<ReturnType<typeof import("playwright").chromium.launch>>>;
}) {
  const executablePath = chromiumExecutable();
  return chromium.launch(executablePath ? { headless: true, executablePath } : { headless: true });
}

function chromiumExecutable() {
  const roots = [
    process.env.PLAYWRIGHT_BROWSERS_PATH,
    path.join(os.homedir(), "Library/Caches/ms-playwright"),
    path.join(os.homedir(), ".cache/ms-playwright"),
  ].filter((root): root is string => Boolean(root));
  const relative = [
    ["chrome-headless-shell-mac-arm64", "chrome-headless-shell"],
    ["chrome-headless-shell-mac-x64", "chrome-headless-shell"],
    ["chrome-headless-shell-linux64", "chrome-headless-shell"],
    ["chrome-mac-arm64", "Google Chrome for Testing.app", "Contents", "MacOS", "Google Chrome for Testing"],
    ["chrome-linux", "chrome"],
  ];
  for (const root of roots) {
    if (!existsSync(root)) continue;
    let entries: string[] = [];
    try {
      entries = readdirSync(root);
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.startsWith("chromium")) continue;
      for (const parts of relative) {
        const candidate = path.join(root, entry, ...parts);
        if (existsSync(candidate)) return candidate;
      }
    }
  }
  return undefined;
}

function asRecord(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

function objectList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object" && !Array.isArray(item));
}

function stringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => text(item)).filter(Boolean);
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : typeof value === "number" ? String(value) : "";
}

function mode<T>(values: T[]): T | null {
  if (values.length === 0) return null;
  const counts = new Map<T, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

function clamp(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

function withoutZipcode(location: string) {
  return location.replace(/[,\s]+\d{5}(?:-\d{4})?\s*$/g, "").replace(/,\s*$/, "").trim();
}

function emphasizeSkills(value: string, skills: string[]) {
  const marked = /\*\*([^*]+)\*\*/g;
  let html = "";
  let last = 0;
  for (const match of value.matchAll(marked)) {
    const index = match.index ?? 0;
    html += emphasizePlain(value.slice(last, index), skills);
    const label = match[1].trim();
    if (label) html += `<strong>${esc(label)}</strong>`;
    last = index + match[0].length;
  }
  html += emphasizePlain(value.slice(last), skills);
  return html;
}

function emphasizePlain(value: string, skills: string[]) {
  const terms = skillTerms(skills);
  if (!value) return "";
  if (terms.length === 0) return esc(value);
  const pattern = new RegExp(`(?<![A-Za-z0-9])(?:${terms.map(escapeRegExp).join("|")})(?![A-Za-z0-9])`, "gi");
  let html = "";
  let last = 0;
  for (const match of value.matchAll(pattern)) {
    const index = match.index ?? 0;
    const found = match[0];
    html += esc(value.slice(last, index));
    const term = terms.find((item) => item.toLowerCase() === found.toLowerCase());
    const keepCase = !term || term.length > 3 || /[^A-Za-z]/.test(term) || term === found;
    html += keepCase ? `<strong>${esc(found)}</strong>` : esc(found);
    last = index + found.length;
  }
  html += esc(value.slice(last));
  return html;
}

function skillTerms(skills: string[]) {
  const terms = new Set<string>();
  for (const skill of skills) {
    const trimmed = skill.trim();
    if (trimmed.length >= 2) terms.add(trimmed);
    for (const part of trimmed.split(/[,;|•]/)) {
      const piece = part.trim();
      if (piece.length >= 2) terms.add(piece);
    }
  }
  return [...terms].sort((left, right) => right.length - left.length);
}

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function esc(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}
