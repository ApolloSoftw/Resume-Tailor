import type { BlockSpec, SectionKey, StyleSpec } from "./pdf-style/analyze";
import { esc, fillParts, renderPdf, sectionTitle, withoutPlaceholders, type OutputBlock, type Segment, type Value } from "./pdf-style/render";
import type { TextStyle } from "./pdf-style/lines";
import { withLinkedin } from "./pdf-style/linkedin";
import type { Part, Token } from "./pdf-style/tokens";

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
  title?: string;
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

export async function buildTailoredResumePdf(json: string, style: StyleSpec, profileName: string, linkedin = "") {
  const resume = parseResumeJson(json);
  if (!resume) return { error: "The saved resume could not be read." };
  if (!resume.name) resume.name = profileName;
  // The profile's address wins over whatever the saved resume recorded.
  resume.contact.linkedin = linkedin.trim() || resume.contact.linkedin;
  const layout = resume.contact.linkedin ? withLinkedin(style) : style;
  const pdf = await renderPdf(layout, resumeBlocks(layout, resume));
  return { pdf, filename: resumeDownloadName(profileName) };
}

export async function buildCoverLetterPdf(
  json: string,
  style: StyleSpec,
  profile: CoverLetterProfile,
  dateLabel: string,
) {
  const letter = parseCoverLetterJson(json);
  if (!letter) return { error: "The saved cover letter could not be read." };
  const pdf = await renderPdf(style, coverBlocks(style, letter, profile, dateLabel));
  return { pdf, filename: coverLetterDownloadName(profile.name) };
}

const DEFAULT_TITLES: Record<SectionKey, string> = {
  summary: "Professional Summary",
  skills: "Technical Skills",
  experience: "Professional Experience",
  education: "Education",
};
const SECTION_ORDER: SectionKey[] = ["summary", "skills", "experience", "education"];

/** Text that follows the style's weight, so `**` markers from the saved content are removed. */
function plain(value: string): Value {
  return { html: esc(value.replace(/\*\*/g, "").trim()) };
}

/** Body text where `**` markers and, when given, technical skills are bold. */
function rich(value: string, skills: string[] = []): Value {
  return { html: emphasizeSkills(value.trim(), skills) };
}

function isUpper(value: string | undefined) {
  return Boolean(value && /[A-Z]/.test(value) && value === value.toUpperCase());
}

function contactValue(token: Token, contact: { email: string; phone: string; location: string; linkedin: string }) {
  if (token === "email") return plain(contact.email);
  if (token === "phone") return plain(contact.phone);
  if (token === "linkedin") return linkedinValue(contact.linkedin);
  if (token === "location") return plain(withoutZipcode(contact.location));
  return null;
}

/** Printed without "https://www." so it fits beside the email and phone; the link keeps the full address. */
function linkedinValue(url: string): Value {
  const value = url.replace(/\*\*/g, "").trim();
  const label = value.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/[?#].*$/, "").replace(/\/+$/, "");
  if (!/^([a-z]+\.)?linkedin\.com\//i.test(label)) return plain(value);
  const href = /^https?:\/\//i.test(value) ? value : `https://${value}`;
  return { html: `<a href="${esc(href)}">${esc(label)}</a>` };
}

function headerBlocks(
  spec: StyleSpec,
  values: { name: string; headline: string; contact: { email: string; phone: string; location: string; linkedin: string } },
) {
  const out: OutputBlock[] = [];
  for (const kind of spec.header) {
    const block = spec.blocks[kind];
    if (!block) continue;
    const sample = block.left.map((part) => part.text).join("");
    const left = fillParts(block.left, (token) => {
      if (token === "name") return plain(values.name);
      if (token === "headline") return plain(values.headline);
      return contactValue(token, values.contact);
    });
    const right = fillParts(block.right, (token) => contactValue(token, values.contact));
    if (left.length === 0 && right.length === 0) continue;
    out.push({ kind, spec: block, left, right, uppercase: (kind === "name" || kind === "headline") && isUpper(sample) });
  }
  return out;
}

/** The layout of a kind the style does not show, borrowed from the closest one it does. */
function blockSpec(spec: StyleSpec, ...kinds: string[]): BlockSpec {
  for (const kind of kinds) if (spec.blocks[kind]) return spec.blocks[kind];
  return {
    left: [],
    right: [],
    align: "left",
    indent: 0,
    style: spec.body,
    leading: null,
    justify: false,
    sample: null,
    decos: [],
  };
}

function segment(value: Value, style: TextStyle): Segment {
  return { html: value.html, style };
}

function resumeBlocks(spec: StyleSpec, resume: ResumeDocument) {
  const out = headerBlocks(spec, { name: resume.name, headline: resume.headline, contact: resume.contact });
  const styled = spec.sections.map((section) => section.key);
  const order = [...styled, ...SECTION_ORDER.filter((key) => !styled.includes(key))];
  const heading = (key: SectionKey) => {
    const title = sectionTitle(spec, key, DEFAULT_TITLES[key]);
    if (!title) return;
    const block = blockSpec(spec, "heading");
    out.push({ kind: "heading", spec: block, left: [segment(plain(title), block.style)], keepWithNext: true });
  };

  for (const key of order) {
    if (key === "summary" && resume.summary) {
      heading(key);
      const block = blockSpec(spec, "summary", "bullet");
      out.push({ kind: "summary", spec: block, left: [segment(rich(resume.summary, resume.technicalSkills), block.style)] });
    }
    if (key === "skills" && resume.technicalSkills.length) {
      heading(key);
      out.push(...skillBlocks(spec, resume.technicalSkills));
    }
    if (key === "experience" && resume.experience.length) {
      heading(key);
      for (const job of resume.experience) out.push(...jobBlocks(spec, job, resume.technicalSkills));
    }
    if (key === "education" && resume.education.length) {
      heading(key);
      for (const school of resume.education) out.push(...educationBlocks(spec, school));
    }
  }
  return out;
}

function skillBlocks(spec: StyleSpec, skills: string[]): OutputBlock[] {
  const block = blockSpec(spec, "skill", "summary", "bullet");
  const { label, value, inline } = spec.skills;
  const segments = (skill: string): Segment[] => {
    const match = /^([^:]{1,48}):\s*(.*)$/.exec(skill.replace(/^\*\*([^*]+:)\*\*/, "$1").trim());
    if (!match) return [segment(rich(skill), value)];
    return [{ html: `${plain(match[1]).html}: `, style: label ?? value }, segment(rich(match[2]), value)];
  };
  // A "Category: items" style has no line per keyword, so loose keywords share one line.
  if (label && !inline && skills.every((skill) => !skill.includes(":"))) {
    return [{ kind: "skill", spec: block, left: [segment(rich(skills.join(", ")), value)] }];
  }
  if (inline) {
    const joined = skills.flatMap((skill, index) => (index ? [{ html: esc(inline), style: value }, ...segments(skill)] : segments(skill)));
    return [{ kind: "skill", spec: block, left: joined }];
  }
  return skills.map((skill) => ({ kind: "skill", spec: block, left: segments(skill), bullet: spec.skillBullet }));
}

function joinDates(spec: StyleSpec, start: string, end: string) {
  return [start, end].filter(Boolean).join(spec.dateRange);
}

/**
 * Builds the lines of one job or school from the style's line templates. Values the
 * template has no place for are added after the closest related one so nothing is lost.
 */
function templateLines(
  spec: StyleSpec,
  family: "job" | "edu",
  count: number,
  values: Partial<Record<Token, string>>,
  extras: Array<{ token: Token; after: Token[]; right?: boolean }>,
) {
  const kinds = Array.from({ length: count }, (_, index) => `${family}:${index}`).filter((kind) => spec.blocks[kind]);
  const templates = kinds.map((kind) => ({ kind, block: spec.blocks[kind], left: [...spec.blocks[kind].left], right: [...spec.blocks[kind].right] }));
  const has = (token: Token) => templates.some((line) => [...line.left, ...line.right].some((part) => part.token === token));
  for (const extra of extras) {
    if (!values[extra.token] || has(extra.token) || templates.length === 0) continue;
    const line = templates.find((item) => item.left.some((part) => extra.after.includes(part.token))) ?? templates[0];
    const column: Part[] = extra.right ? line.right : line.left;
    const style = (column.at(-1) ?? line.left.at(-1))?.style ?? line.block.style;
    column.push({ token: extra.token, text: "", sep: extra.right ? " " : " | ", style });
  }
  return templates.flatMap(({ kind, block, left, right }) => {
    const value = (token: Token) => (values[token] ? plain(values[token]!) : null);
    const filledLeft = fillParts(left, value);
    const filledRight = fillParts(right, value);
    if (filledLeft.length === 0 && filledRight.length === 0) return [];
    const output: OutputBlock = { kind, spec: block, left: filledLeft, right: filledRight, keepWithNext: true };
    return [output];
  });
}

function jobBlocks(spec: StyleSpec, job: ResumeDocument["experience"][number], skills: string[]) {
  const values: Partial<Record<Token, string>> = {
    role: job.role,
    company: job.company,
    location: withoutZipcode(job.location),
    dates: joinDates(spec, job.startDate, job.endDate),
  };
  let head = templateLines(spec, "job", spec.jobLines, values, [
    { token: "company", after: ["role"] },
    { token: "role", after: ["company"] },
    { token: "location", after: ["company"] },
    { token: "dates", after: ["role"], right: true },
  ]);
  if (head.length === 0) {
    const block = blockSpec(spec, "bullet", "summary");
    const style = { ...block.style, weight: 700 };
    head = [{ kind: "job:0", spec: block, left: [segment(plain([job.role, job.company, values.location, values.dates].filter(Boolean).join(" | ")), style)], keepWithNext: true }];
  }

  const block = blockSpec(spec, "bullet", "summary");
  const highlights = job.highlights.map((item) => item.replace(/^[\s•\-–]+/, "").trim()).filter(Boolean);
  if (highlights.length === 0) return head;
  if (spec.paragraphHighlights) {
    return [...head, { kind: "bullet", spec: block, left: [segment(rich(highlights.join(" "), skills), block.style)] }];
  }
  const bullet = spec.bullet ?? { glyph: "•", markerX: block.indent + 2, textX: block.style.size, style: block.style };
  return [...head, ...highlights.map((item): OutputBlock => ({ kind: "bullet", spec: block, left: [segment(rich(item, skills), block.style)], bullet }))];
}

function educationBlocks(spec: StyleSpec, school: ResumeDocument["education"][number]) {
  const degree = school.degree.trim();
  const major = school.major.trim();
  const repeated = Boolean(major && degree.toLowerCase().includes(major.toLowerCase()));
  const joiner = /bachelor|master|associate|doctor|\bof\b/i.test(degree) ? " in " : " ";
  const values: Partial<Record<Token, string>> = {
    degree,
    major: repeated ? "" : major,
    credential: repeated ? degree : [degree, major].filter(Boolean).join(joiner),
    school: school.university,
    dates: joinDates(spec, school.startDate, school.endDate),
  };
  const used = spec.blocks["edu:0"] ? Array.from({ length: spec.eduLines }, (_, index) => spec.blocks[`edu:${index}`]) : [];
  const combined = used.some((block) => block && [...block.left, ...block.right].some((part) => part.token === "credential"));
  if (!combined && !degree) values.degree = major;
  let lines = templateLines(spec, "edu", spec.eduLines, values, [
    ...(combined ? [] : ([{ token: "degree", after: ["school"] }, { token: "major", after: ["degree"] }] as Array<{ token: Token; after: Token[] }>)),
    { token: "school", after: ["credential", "degree"] },
    { token: "dates", after: ["school", "credential", "degree"], right: true },
  ]);
  if (lines.length === 0) {
    const block = blockSpec(spec, "summary", "bullet");
    lines = [{ kind: "edu:0", spec: block, left: [segment(plain([values.credential, school.university, values.dates].filter(Boolean).join(" | ")), block.style)] }];
  }
  return lines.map((line, index) => ({ ...line, keepWithNext: index < lines.length - 1 }));
}

function closingLines(closing: string, name: string) {
  const escaped = name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const first = name.trim().split(/\s+/)[0]?.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return closing
    .split(/\n+/)
    .map((line) => line.trim())
    .map((line) => (escaped ? line.replace(new RegExp(`(?:[,\\s]+)?(?:${escaped}|${first})\\s*$`, "i"), (match, offset: number) => (offset > 0 ? "," : "")) : line))
    .map((line) => line.replace(/,+$/, ","))
    .filter(Boolean);
}

/** A fixed recipient line such as "Hiring Manager", even when the sample wrote it as a placeholder. */
function recipientText(text: string) {
  const cleaned = withoutPlaceholders(text);
  if (cleaned) return cleaned;
  if (/team|committee/i.test(text)) return "Hiring Team";
  return /hiring|recruit|manager|talent/i.test(text) ? "Hiring Manager" : "";
}

function coverBlocks(spec: StyleSpec, letter: CoverLetterDocument, profile: CoverLetterProfile, dateLabel: string) {
  const contact = { email: profile.email, phone: profile.phone, location: profile.location, linkedin: profile.linkedin };
  const out = headerBlocks(spec, { name: profile.name, headline: profile.title ?? "", contact });
  const push = (kind: string, value: Value, ...fallback: string[]) => {
    const block = blockSpec(spec, kind, ...fallback, "paragraph");
    out.push({ kind, spec: block, left: [segment(value, block.style)] });
  };
  const order = [...spec.bodyOrder];
  if (!order.includes("greeting")) order.splice(Math.max(0, order.indexOf("paragraph")), 0, "greeting");
  if (!order.includes("closing")) order.push("closing", "signature:0");

  for (const kind of order) {
    const block = spec.blocks[kind];
    if (kind === "date" && dateLabel) push("date", plain(dateLabel));
    else if (kind.startsWith("recipient:") && block) {
      const left = fillParts(block.left, (token, part) => {
        if (token === "company") return plain(letter.company);
        if (token === "literal") return plain(part.text);
        return null;
      });
      const literal = block.left.length === 1 && block.left[0].token === "literal";
      const fixed = literal ? recipientText(block.left[0].text) : "";
      const filled = literal ? (fixed ? [segment(plain(fixed), block.style)] : []) : left;
      if (filled.length) out.push({ kind, spec: block, left: filled });
    } else if (kind === "subject" && block && letter.role) {
      const left = fillParts(block.left, (token) => (token === "role" ? plain(letter.role) : null));
      out.push({ kind, spec: block, left });
    } else if (kind === "greeting") push("greeting", plain(letter.greeting));
    else if (kind === "paragraph") letter.paragraphs.forEach((paragraph) => push("paragraph", rich(paragraph)));
    else if (kind === "closing") closingLines(letter.closing, profile.name).forEach((line) => push("closing", plain(line)));
    else if (kind === "signature:0") {
      const first = profile.name.trim().split(/\s+/)[0] ?? "";
      push("signature:0", plain(spec.signatureFirstName ? first : profile.name), "closing");
    } else if (kind.startsWith("signature:") && block) {
      const left = fillParts(block.left, (token) => contactValue(token, contact));
      if (left.length) out.push({ kind, spec: block, left });
    }
  }
  return out;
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
