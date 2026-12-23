import { fontLabel } from "./fonts";
import { buildLines, dominantStyle, median, type Line, type TextStyle } from "./lines";
import { readStylePdf, type Shape, type StylePdf } from "./read";
import { contactParts, dateSeparator, educationParts, hasDate, jobParts, wholeLine, type Part, type Token } from "./tokens";

export type StyleKind = "resume" | "cover";
export type SectionKey = "summary" | "skills" | "experience" | "education";
export type Align = "left" | "center" | "right";

export type Anchor = { at: "page" | "textStart" | "textEnd" | "textCenter"; x: number };
/** A rule, band or box drawn relative to a line's baseline. */
export type Deco = {
  endKind: string | null;
  top: number;
  bottom: number;
  x0: Anchor;
  x1: Anchor;
  fill: string | null;
  stroke: string | null;
  lineWidth: number;
};

export type BlockSpec = {
  left: Part[];
  right: Part[];
  align: Align;
  indent: number;
  style: TextStyle;
  leading: number | null;
  justify: boolean;
  sample: { text: string; width: number } | null;
  decos: Deco[];
};

export type BulletSpec = { glyph: string; markerX: number; textX: number; style: TextStyle };

export type StyleSpec = {
  kind: StyleKind;
  page: { width: number; height: number; top: number; right: number; bottom: number; left: number };
  blocks: Record<string, BlockSpec>;
  gaps: Record<string, number>;
  header: string[];
  sections: Array<{ key: SectionKey; title: string }>;
  uppercaseHeadings: boolean;
  jobLines: number;
  eduLines: number;
  recipientLines: number;
  signatureLines: number;
  bodyOrder: string[];
  bullet: BulletSpec | null;
  skillBullet: BulletSpec | null;
  skills: { inline: string | null; label: TextStyle | null; value: TextStyle };
  paragraphHighlights: boolean;
  dateRange: string;
  body: TextStyle;
  signatureFirstName: boolean;
  art: Array<Pick<Shape, "d" | "fill" | "stroke" | "lineWidth">>;
  fonts: Array<{ source: string; family: string; label: string; exact: boolean }>;
  warnings: string[];
};

export type Analysis = { spec: StyleSpec } | { error: string };

type Labeled = { line: Line; kind: string; wrap: boolean };
type Box = { left: number; right: number; width: number; pageWidth: number };

const TWO_COLUMNS = "This PDF uses a two-column layout, which cannot be reproduced yet. Upload a single-column style.";
const SECTION = /\b(summary|profile|objective|about|skills?|competenc(?:y|ies)|expertise|technolog(?:y|ies)|proficienc(?:y|ies)|experience|employment|work history|career history|education|academic background|achievements?|accomplishments?|projects?|certifications?|licenses?|awards?|languages|publications|interests|volunteer(?:ing)?)\b/i;
const CONTACT = /@|e-?mail|linkedin|github|https?:|www\.|phone|mobile|\+?\(?\d[\d().\s-]{7,}\d|\bcity\b|\bstate\b|,\s*[A-Z]{2}\b|location|\bremote\b/i;

export async function analyzeStylePdf(kind: StyleKind, bytes: Uint8Array): Promise<Analysis> {
  let pdf: StylePdf;
  try {
    pdf = await readStylePdf(bytes);
  } catch {
    return { error: "This PDF could not be opened. Export it again and upload the new file." };
  }
  const lines = buildLines(pdf);
  if (lines.filter((line) => /[A-Za-z]{3}/.test(line.text)).length < 3) {
    return { error: "This PDF has no selectable text, so its fonts and layout cannot be read. Export it from a document editor instead of scanning it." };
  }
  return kind === "resume" ? analyzeResume(pdf, lines) : analyzeCover(pdf, lines);
}

function sectionKey(value: string): SectionKey | "other" {
  value = value.replace(/\s+/g, " ");
  if (/skill|competenc|expertise|technolog|proficienc/i.test(value)) return "skills";
  if (/educat|academic/i.test(value)) return "education";
  if (/experience|employment|work history|career history/i.test(value)) return "experience";
  if (/summary|profile|objective|about/i.test(value)) return "summary";
  return "other";
}

function findName(lines: Line[], pageHeight: number) {
  const top = lines.filter((line) => line.page === 0 && line.y < pageHeight * 0.35);
  const pool = top.length > 0 ? top : lines.filter((line) => line.page === 0);
  return pool.reduce((best, line) => (line.size > best.size + 0.2 ? line : best));
}

function commonStyle(lines: Line[]) {
  const text = lines.map((line) => line.text).join("");
  const chars = lines.flatMap((line) => line.chars);
  return dominantStyle(text, chars);
}

function isHeading(line: Line, body: TextStyle, name: Line) {
  if (line.marker || line === name || line.text.length > 44 || /[[\]:|@•]/.test(line.text) || line.column >= 0) return false;
  if (!SECTION.test(line.text.replace(/\s+/g, " "))) return false;
  const upper = line.text === line.text.toUpperCase();
  return line.style.weight >= 600 || line.size > body.size + 0.4 || upper || line.style.color !== body.color || line.style.family !== body.family;
}

function contentBox(pdf: StylePdf, lines: Line[]): Box {
  const left = Math.max(18, Math.min(...lines.map((line) => line.marker?.x ?? line.x0)));
  // Wide rules and bands mark the text width. Page frames are tall and sit outside it.
  const rules = pdf.shapes.filter((shape) => shape.x0 > 4 && shape.x1 < pdf.pageWidth - 4 && shape.x1 - shape.x0 > pdf.pageWidth * 0.5 && shape.y1 - shape.y0 < 60);
  const right = Math.max(...lines.map((line) => line.x1), ...rules.map((shape) => shape.x1));
  // Ragged text stops short of the margin, so margins are assumed even unless something reaches further.
  const rightMargin = Math.max(12, Math.min(pdf.pageWidth - right, left));
  return { left, right: pdf.pageWidth - rightMargin, width: pdf.pageWidth - left - rightMargin, pageWidth: pdf.pageWidth };
}

function alignOf(line: Line, box: Box): Align {
  const start = line.marker?.x ?? line.x0;
  const middle = (start + line.x1) / 2;
  const tolerance = Math.max(6, box.width * 0.02);
  const centered = [(box.left + box.right) / 2, box.pageWidth / 2].some((center) => Math.abs(middle - center) <= tolerance);
  if (centered && start > box.left + box.width * 0.04) return "center";
  if (line.x1 > box.right - 4 && start > box.left + box.width * 0.5) return "right";
  return "left";
}

function blockFrom(line: Line, box: Box, left: Part[], right: Part[] = []): BlockSpec {
  const align = alignOf(line, box);
  return {
    left,
    right,
    align,
    indent: align === "left" && line.x0 - box.left > 1.5 ? line.x0 - box.left : 0,
    style: line.style,
    leading: null,
    justify: false,
    sample: line.sample,
    decos: [],
  };
}

function simpleBlock(line: Line, box: Box, token: Token) {
  return blockFrom(line, box, wholeLine(line, token));
}

function bulletFrom(line: Line, box: Box): BulletSpec {
  const marker = line.marker!;
  return { glyph: marker.glyph, markerX: marker.x - box.left, textX: marker.textX - marker.x, style: marker.style };
}

/** Labels a header (name, headline and contact lines) shared by resumes and cover letters. */
function readHeader(headerLines: Line[], name: Line, box: Box, blocks: Record<string, BlockSpec>, labeled: Labeled[]) {
  const header = ["name"];
  blocks.name = simpleBlock(name, box, "name");
  labeled.push({ line: name, kind: "name", wrap: false });
  let contacts = 0;
  for (const line of headerLines) {
    if (line === name) continue;
    const contactLike = CONTACT.test(line.text) || /\s\|\s/.test(line.text);
    if (!contactLike && contacts === 0 && !blocks.headline) {
      blocks.headline = simpleBlock(line, box, "headline");
      header.push("headline");
      labeled.push({ line, kind: "headline", wrap: false });
      continue;
    }
    // A link broken across two lines ends the first one with "-" or "/".
    const overflow = contacts > 0 && /[-/]$/.test(headerLines[headerLines.indexOf(line) - 1]?.text ?? "");
    const parts = overflow ? [] : contactParts(line).filter((part) => part.token === "literal" || !header.some((kind) => blocks[kind]?.left.some((item) => item.token === part.token)));
    if (parts.length === 0) {
      // A wrapped link or other overflow of the previous contact line.
      if (contacts > 0) labeled.push({ line, kind: `contact:${contacts - 1}`, wrap: true });
      continue;
    }
    const kind = `contact:${contacts}`;
    blocks[kind] = blockFrom(line, box, parts);
    header.push(kind);
    labeled.push({ line, kind, wrap: false });
    contacts += 1;
  }
  return header;
}

function analyzeResume(pdf: StylePdf, lines: Line[]): Analysis {
  // Right-hand columns normally hold short dates or places. Several long ones mean a second column of text.
  const sideBySide = lines.filter((line) => line.column >= 0 && line.column > 26 && line.text.length - line.column > 26);
  const pairedHeadings = lines.some((line) => line.column > 0 && [line.text.slice(0, line.column), line.text.slice(line.column)].every((half) => half.trim().length < 30 && SECTION.test(half)));
  if (sideBySide.length >= 4 || pairedHeadings) return { error: TWO_COLUMNS };
  const name = findName(lines, pdf.pageHeight);
  const body = commonStyle(lines.filter((line) => line !== name));
  const after = lines.slice(lines.indexOf(name) + 1);
  const headings = after.filter((line) => isHeading(line, body, name));
  const keys = headings.map((line) => sectionKey(line.text));
  if (!keys.includes("experience") || keys.filter((key) => key !== "other").length < 2) {
    return { error: "Section headings such as Summary, Skills, Experience and Education were not found in this resume PDF." };
  }
  const columnsError = twoColumnError(pdf, headings);
  if (columnsError) return { error: columnsError };

  const box = contentBox(pdf, lines);
  const blocks: Record<string, BlockSpec> = {};
  const labeled: Labeled[] = [];
  const warnings: string[] = [];

  let headerEnd = lines.indexOf(headings[0]);
  const headerStart = lines.indexOf(name);
  // A summary printed straight under the contact details, without its own heading.
  const untitled = lines.slice(headerStart + 1, headerEnd).findIndex((line) => line.text.length > 90 && !CONTACT.test(line.text));
  let summaryLines: Line[] = [];
  if (untitled >= 0) {
    summaryLines = lines.slice(headerStart + 1 + untitled, headerEnd);
    headerEnd = headerStart + 1 + untitled;
  }
  const header = readHeader(lines.slice(headerStart, headerEnd), name, box, blocks, labeled);

  const sections: StyleSpec["sections"] = [];
  const addSummary = (content: Line[]) => readParagraph(content, box, "summary", blocks, labeled);
  if (summaryLines.length) {
    sections.push({ key: "summary", title: "" });
    addSummary(summaryLines);
  }

  let jobLines = 0;
  let eduLines = 0;
  let bullet: BulletSpec | null = null;
  let skillBullet: BulletSpec | null = null;
  let skills: StyleSpec["skills"] = { inline: null, label: null, value: body };
  let paragraphHighlights = false;
  let dateRange = " – ";

  headings.forEach((heading, index) => {
    const start = lines.indexOf(heading) + 1;
    const end = index + 1 < headings.length ? lines.indexOf(headings[index + 1]) : lines.length;
    const content = lines.slice(start, end);
    const key = sectionKey(heading.text);
    if (!blocks.heading) blocks.heading = simpleBlock(heading, box, "literal");
    labeled.push({ line: heading, kind: "heading", wrap: false });
    if (key === "other" || sections.some((section) => section.key === key)) {
      content.forEach((line) => labeled.push({ line, kind: "other", wrap: false }));
      return;
    }
    sections.push({ key, title: heading.text.replace(/\s+/g, " ") });
    if (content.length === 0) return;

    if (key === "summary") addSummary(content);
    else if (key === "skills") {
      const read = readSkills(content, box, blocks, labeled);
      skillBullet = read.bullet;
      skills = read.skills;
    } else if (key === "experience") {
      const read = readJobs(content, box, blocks, labeled);
      jobLines = read.jobLines;
      bullet = read.bullet;
      paragraphHighlights = read.paragraphs;
      dateRange = read.dateRange ?? dateRange;
    } else {
      eduLines = readEducation(content, box, blocks, labeled);
      const dated = content.find((line) => hasDate(line.text) && /[–—-]/.test(line.text));
      if (dated && dateRange === " – ") dateRange = dateSeparator(dated.text);
    }
  });

  const headingLines = labeled.filter((item) => item.kind === "heading").map((item) => item.line);
  const spec = finishSpec({
    kind: "resume",
    pdf,
    lines,
    box,
    blocks,
    labeled,
    headings: headingLines,
    header,
    sections,
    warnings,
  });
  return {
    spec: {
      ...spec,
      uppercaseHeadings: headingLines.every((line) => line.text === line.text.toUpperCase()),
      jobLines,
      eduLines,
      recipientLines: 0,
      signatureLines: 0,
      bodyOrder: [],
      bullet,
      skillBullet,
      skills,
      paragraphHighlights,
      dateRange,
      body: blocks.summary?.style ?? blocks.bullet?.style ?? body,
      signatureFirstName: false,
    },
  };
}

function twoColumnError(pdf: StylePdf, headings: Line[]) {
  const far = headings.some((first) =>
    headings.some((second) => first.page === second.page && second.x0 - first.x0 > pdf.pageWidth * 0.3 && first.x1 < pdf.pageWidth * 0.55 && second.x0 > pdf.pageWidth * 0.45 && Math.abs(first.y - second.y) < pdf.pageHeight * 0.3),
  );
  return far ? TWO_COLUMNS : null;
}

/** Wrapped paragraph lines share one block; a larger gap starts a new paragraph. */
function readParagraph(content: Line[], box: Box, kind: string, blocks: Record<string, BlockSpec>, labeled: Labeled[]) {
  content.forEach((line, index) => {
    const previous = content[index - 1];
    const wrap = Boolean(previous && previous.page === line.page && line.y - previous.y < line.size * 1.9);
    if (!blocks[kind]) blocks[kind] = simpleBlock(line, box, "literal");
    labeled.push({ line, kind, wrap });
  });
  if (blocks[kind]) {
    blocks[kind].align = "left";
    blocks[kind].indent = Math.max(0, Math.min(...content.map((line) => line.x0)) - box.left);
    if (blocks[kind].indent < 1.5) blocks[kind].indent = 0;
    if (content.length === 1 && alignOf(content[0], box) === "center") blocks[kind].align = "center";
    blocks[kind].style = commonStyle(content);
    blocks[kind].justify = isJustified(content, box);
    blocks[kind].sample = null;
  }
}

function isJustified(content: Line[], box: Box) {
  const full = content.filter((line, index) => {
    const next = content[index + 1];
    return next && next.page === line.page && next.y - line.y < line.size * 1.9;
  });
  return full.length >= 2 && full.every((line) => Math.abs(line.x1 - box.right) < 1.6);
}

function readSkills(content: Line[], box: Box, blocks: Record<string, BlockSpec>, labeled: Labeled[]) {
  let bullet: BulletSpec | null = null;
  let label: TextStyle | null = null;
  let value: TextStyle | null = null;
  const anyBullet = content.some((line) => line.marker);
  const anyLabel = content.some((line) => /^[^:]{1,48}:/.test(line.text));
  const piped = !anyBullet && !anyLabel && content.some((line) => /\s\|\s/.test(line.text));
  content.forEach((line, index) => {
    const previous = content[index - 1];
    const close = Boolean(previous && previous.page === line.page && line.y - previous.y < line.size * 1.75);
    const wrap = close && !line.marker && (anyBullet ? line.x0 > box.left + 4 : anyLabel ? !/^[^:]{1,48}:/.test(line.text) : piped);
    if (!blocks.skill) {
      blocks.skill = simpleBlock(line, box, "literal");
      blocks.skill.align = piped ? alignOf(line, box) : "left";
      if (line.marker) blocks.skill.indent = 0;
      blocks.skill.sample = null;
    }
    if (line.marker && !bullet) bullet = bulletFrom(line, box);
    const colon = line.text.indexOf(":");
    if (colon > 0 && colon < 48 && !label) {
      label = dominantStyle(line.text, line.chars, 0, colon + 1);
      if (line.text.slice(colon + 1).trim()) value = dominantStyle(line.text, line.chars, colon + 1);
    }
    labeled.push({ line, kind: "skill", wrap });
  });
  if (blocks.skill) blocks.skill.style = value ?? commonStyle(content);
  const inline = piped ? /\s*\|\s*/.exec(content.find((line) => /\|/.test(line.text))!.text)?.[0] ?? " | " : null;
  return { bullet, skills: { inline, label, value: value ?? commonStyle(content) } };
}

function readJobs(content: Line[], box: Box, blocks: Record<string, BlockSpec>, labeled: Labeled[]) {
  type Item = { line: Line; type: "header" | "bullet" | "body" | "cont" };
  const items: Item[] = [];
  for (const line of content) {
    const previous = items.at(-1);
    const dated = hasDate(line.text) && (line.column >= 0 || line.text.length < 90);
    const close = previous && previous.line.page === line.page && line.y - previous.line.y < line.size * 1.75;
    const sameStyle = previous && Math.abs(previous.line.style.size - line.style.size) < 0.4 && previous.line.style.weight === line.style.weight;
    let type: Item["type"] = "header";
    if (line.marker) type = "bullet";
    else if (previous && (previous.type === "bullet" || previous.type === "cont") && close && !dated && sameStyle && line.x0 > (previous.line.marker?.x ?? previous.line.x0 - 1) + 2) type = "cont";
    else if (previous && previous.type === "body" && close && !dated && sameStyle) type = "cont";
    else if (!dated && line.style.weight < 600 && line.column < 0 && (line.text.length > 75 || (line.text.startsWith("[") && line.text.length > 55 && !/\s\|\s/.test(line.text)))) type = "body";
    items.push({ line, type });
  }

  const headerGroups: Line[][] = [];
  items.forEach((item, index) => {
    if (item.type !== "header") return;
    if (index === 0 || items[index - 1].type !== "header") headerGroups.push([]);
    headerGroups.at(-1)!.push(item.line);
  });
  const template = (headerGroups[0] ?? []).slice(0, 4);
  const parsed = jobParts(template);
  template.forEach((line, index) => {
    const { left, right } = parsed[index];
    blocks[`job:${index}`] = blockFrom(line, box, left, right);
    blocks[`job:${index}`].sample = null;
  });

  const bulletItem = items.find((item) => item.type === "bullet") ?? items.find((item) => item.type === "body");
  let bullet: BulletSpec | null = null;
  if (bulletItem) {
    blocks.bullet = simpleBlock(bulletItem.line, box, "literal");
    blocks.bullet.align = "left";
    blocks.bullet.sample = null;
    if (bulletItem.line.marker) {
      bullet = bulletFrom(bulletItem.line, box);
      blocks.bullet.indent = 0;
    }
    const bodies = items.filter((item) => item.type !== "header").map((item) => item.line);
    blocks.bullet.style = commonStyle(bodies);
    blocks.bullet.justify = isJustified(bodies, box);
  }

  let lineInGroup = 0;
  items.forEach((item, index) => {
    if (item.type === "header") {
      if (index === 0 || items[index - 1].type !== "header") {
        lineInGroup = 0;
      } else lineInGroup += 1;
      const kind = `job:${Math.min(lineInGroup, Math.max(0, template.length - 1))}`;
      labeled.push({ line: item.line, kind, wrap: false });
    } else labeled.push({ line: item.line, kind: "bullet", wrap: item.type === "cont" });
  });

  const dated = template.map((line) => line.text).join("  ");
  const rangeSource = parsed.flatMap((row) => [...row.left, ...row.right]).find((item) => item.token === "dates")?.text ?? dated;
  return {
    jobLines: template.length,
    bullet,
    paragraphs: !bullet && items.some((item) => item.type === "body"),
    dateRange: hasDate(rangeSource) && /[–—-]|\sto\s/.test(rangeSource) ? dateSeparator(rangeSource) : null,
  };
}

function readEducation(content: Line[], box: Box, blocks: Record<string, BlockSpec>, labeled: Labeled[]) {
  const first: Line[] = [];
  const signature = (line: Line) => educationParts([line])[0].left[0]?.token;
  for (const line of content) {
    const previous = first.at(-1);
    if (previous && (line.page !== previous.page || line.y - previous.y > line.size * 2.2 || signature(line) === signature(first[0]))) break;
    first.push(line);
    if (first.length === 4) break;
  }
  const parsed = educationParts(first);
  first.forEach((line, index) => {
    const { left, right } = parsed[index];
    blocks[`edu:${index}`] = blockFrom(line, box, left, right);
    blocks[`edu:${index}`].sample = null;
  });
  content.forEach((line, index) => {
    labeled.push({ line, kind: `edu:${index % Math.max(1, first.length)}`, wrap: false });
  });
  return first.length;
}

function analyzeCover(pdf: StylePdf, lines: Line[]): Analysis {
  const name = findName(lines, pdf.pageHeight);
  const after = lines.slice(lines.indexOf(name) + 1);
  const isGreeting = (line: Line) => /^\[?(dear|hello|hi\b|to whom|greetings)/i.test(line.text);
  const isSubject = (line: Line) => /^(re|subject)\s*:/i.test(line.text);
  const isDateLine = (line: Line) => /^\[?date\]?$/i.test(line.text) || (hasDate(line.text) && line.text.length < 34);
  const start = after.findIndex((line) => isGreeting(line) || isSubject(line) || isDateLine(line) || /^\[?(hiring|recruit)/i.test(line.text) || line.text.length > 70);
  if (start < 0) return { error: "A greeting and letter paragraphs were not found in this cover letter PDF." };

  const box = contentBox(pdf, lines);
  const blocks: Record<string, BlockSpec> = {};
  const labeled: Labeled[] = [];
  const header = readHeader([name, ...after.slice(0, start)], name, box, blocks, labeled);

  const rest = after.slice(start);
  let greeting = rest.findIndex(isGreeting);
  if (greeting < 0) greeting = rest.findIndex((line) => line.text.length > 70) - 1;
  const closingPattern = /^\[?(sincerely|best regards|regards|kind regards|warm regards|warmly|respectfully|best|cordially|thank you|thanks|yours(?: truly| faithfully| sincerely)?)\b[^.]{0,6}$/i;
  let closing = rest.findIndex((line, index) => index > greeting && closingPattern.test(line.text));
  if (closing < 0) closing = rest.length;

  const bodyOrder: string[] = [];
  const addKind = (kind: string) => {
    if (!bodyOrder.includes(kind)) bodyOrder.push(kind);
  };
  let recipients = 0;
  rest.slice(0, Math.max(0, greeting)).forEach((line) => {
    if (isSubject(line)) {
      const match = /^((?:re|subject)\s*:\s*)/i.exec(line.text)!;
      const prefix = dominantStyle(line.text, line.chars, 0, match[1].length);
      const value = dominantStyle(line.text, line.chars, match[1].length);
      blocks.subject = blockFrom(line, box, [
        { token: "literal", text: match[1], sep: "", style: prefix },
        { token: "role", text: line.text.slice(match[1].length), sep: "", style: value },
      ]);
      addKind("subject");
      labeled.push({ line, kind: "subject", wrap: false });
    } else if (isDateLine(line) && !blocks.date) {
      blocks.date = simpleBlock(line, box, "dates");
      addKind("date");
      labeled.push({ line, kind: "date", wrap: false });
    } else {
      const kind = `recipient:${recipients}`;
      let token: Token = "company";
      if (/hiring|recruit|manager|team|committee|talent/i.test(line.text)) token = "literal";
      else if (/city|state|address|location|,\s*[A-Z]{2}\b|^\d+\s/i.test(line.text)) token = "location";
      blocks[kind] = simpleBlock(line, box, token);
      blocks[kind].sample = null;
      addKind(kind);
      labeled.push({ line, kind, wrap: false });
      recipients += 1;
    }
  });

  if (greeting >= 0) {
    const line = rest[greeting];
    blocks.greeting = simpleBlock(line, box, "literal");
    addKind("greeting");
    labeled.push({ line, kind: "greeting", wrap: false });
  }

  const paragraphLines = rest.slice(greeting + 1, closing);
  if (paragraphLines.length === 0) return { error: "Letter paragraphs were not found in this cover letter PDF." };
  const steps = paragraphLines.slice(1).map((line, index) => line.y - paragraphLines[index].y).filter((gap) => gap > 0 && gap < paragraphLines[0].size * 2.4);
  const leading = steps.length ? Math.min(...steps) : paragraphLines[0].size * 1.4;
  paragraphLines.forEach((line, index) => {
    const previous = paragraphLines[index - 1];
    const wrap = Boolean(previous && previous.page === line.page && line.y - previous.y <= leading * 1.3);
    labeled.push({ line, kind: "paragraph", wrap });
  });
  blocks.paragraph = simpleBlock(paragraphLines[0], box, "literal");
  blocks.paragraph.align = "left";
  blocks.paragraph.indent = Math.max(0, Math.min(...paragraphLines.map((line) => line.x0)) - box.left);
  if (blocks.paragraph.indent < 1.5) blocks.paragraph.indent = 0;
  blocks.paragraph.style = commonStyle(paragraphLines);
  blocks.paragraph.justify = isJustified(paragraphLines, box);
  blocks.paragraph.sample = null;
  addKind("paragraph");

  let signatureLines = 0;
  let signatureFirstName = false;
  if (closing < rest.length) {
    blocks.closing = simpleBlock(rest[closing], box, "literal");
    addKind("closing");
    labeled.push({ line: rest[closing], kind: "closing", wrap: false });
    rest.slice(closing + 1, closing + 4).forEach((line, index) => {
      const kind = `signature:${index}`;
      const parts = index === 0 ? wholeLine(line, "name") : contactParts(line);
      if (parts.length === 0) return;
      blocks[kind] = blockFrom(line, box, parts);
      blocks[kind].sample = null;
      addKind(kind);
      labeled.push({ line, kind, wrap: false });
      signatureLines = index + 1;
      if (index === 0) {
        const words = name.text.replace(/[[\]]/g, "").trim().split(/\s+/);
        signatureFirstName = words.length > 1 && line.text.replace(/[[\]]/g, "").trim().toLowerCase() === words[0].toLowerCase();
      }
    });
  }

  const spec = finishSpec({ kind: "cover", pdf, lines, box, blocks, labeled, headings: [], header, sections: [], warnings: [] });
  return {
    spec: {
      ...spec,
      uppercaseHeadings: false,
      jobLines: 0,
      eduLines: 0,
      recipientLines: recipients,
      signatureLines,
      bodyOrder,
      bullet: null,
      skillBullet: null,
      skills: { inline: null, label: null, value: blocks.paragraph.style },
      paragraphHighlights: false,
      dateRange: " – ",
      body: blocks.paragraph.style,
      signatureFirstName,
    },
  };
}

function finishSpec(input: {
  kind: StyleKind;
  pdf: StylePdf;
  lines: Line[];
  box: Box;
  blocks: Record<string, BlockSpec>;
  labeled: Labeled[];
  headings: Line[];
  header: string[];
  sections: StyleSpec["sections"];
  warnings: string[];
}) {
  const { pdf, lines, box, blocks, warnings } = input;
  const firstPage = lines.filter((line) => line.page === 0);
  const first = firstPage[0];
  const top = clamp(first.y - first.size * 0.95, 18, 90);
  const page = {
    width: pdf.pageWidth,
    height: pdf.pageHeight,
    top,
    left: box.left,
    right: pdf.pageWidth - box.right,
    bottom: clamp(Math.min(top, box.left), 22, 54),
  };

  const gaps: Record<string, number[]> = {};
  const leading: Record<string, number[]> = {};
  const add = (target: Record<string, number[]>, key: string, value: number) => (target[key] ??= []).push(value);
  const order = [...input.labeled].sort((a, b) => lines.indexOf(a.line) - lines.indexOf(b.line));
  order.forEach((item, index) => {
    const previous = order[index - 1];
    if (!previous) return add(gaps, `^>${item.kind}`, item.line.y - top);
    if (previous.line.page !== item.line.page) return;
    const gap = item.line.y - previous.line.y;
    if (gap <= 0) return;
    if (item.wrap) return add(leading, item.kind, gap);
    add(gaps, `${previous.kind}>${item.kind}`, gap);
    // Gaps before a section heading or a job do not depend much on what came before.
    if (previous.kind !== "heading") add(gaps, `*>${item.kind}`, gap);
  });
  // Lines the sample never wraps take the line spacing of the text that does wrap.
  const ratios = Object.entries(leading).flatMap(([kind, values]) => (blocks[kind] ? values.map((value) => value / blocks[kind].style.size) : []));
  const ratio = clamp(median(ratios) ?? 1.25, 1.1, 1.8);
  for (const [kind, block] of Object.entries(blocks)) {
    block.leading = median(leading[kind] ?? []) ?? Math.round(block.style.size * ratio * 100) / 100;
  }

  attachShapes(pdf, lines, box, blocks, order, input.headings);
  const art = pageArt(pdf, lines);

  const fonts = new Map<string, StyleSpec["fonts"][number]>();
  for (const run of pdf.runs) {
    if (/wingdings|symbol|fontawesome|dingbat/i.test(run.font.source)) continue;
    fonts.set(run.font.source, { source: run.font.source, family: run.font.family, label: fontLabel(run.font.family), exact: run.font.exact });
  }
  if (pdf.images > 0) warnings.push("Pictures, photos and logos in the style are not copied.");
  if (pdf.pageCount > 3) warnings.push("Only the first three pages are read.");

  return {
    kind: input.kind,
    page,
    blocks,
    gaps: Object.fromEntries(Object.entries(gaps).map(([key, values]) => [key, median(values)!])),
    header: input.header,
    sections: input.sections,
    art,
    fonts: [...fonts.values()],
    warnings,
  };
}

function isWhite(color: string | null) {
  if (!color) return true;
  return [1, 3, 5].every((index) => Number.parseInt(color.slice(index, index + 2), 16) > 250);
}

type Placed = { shape: Shape; y0: number; y1: number };

function visibleShapes(pdf: StylePdf): Placed[] {
  return pdf.shapes
    .filter((shape) => !(isWhite(shape.fill) && (!shape.stroke || isWhite(shape.stroke))))
    .map((shape) => {
      const half = shape.stroke && !shape.fill ? shape.lineWidth / 2 : 0;
      return { shape, y0: shape.y0 - half, y1: shape.y1 + half };
    })
    .filter(({ shape }) => shape.x1 > 0 && shape.x0 < pdf.pageWidth && shape.y1 > 0 && shape.y0 < pdf.pageHeight);
}

function classify(pdf: StylePdf, lines: Line[], placed: Placed) {
  const { shape, y0, y1 } = placed;
  const width = shape.x1 - shape.x0;
  const height = y1 - y0;
  const onPage = lines.filter((line) => line.page === shape.page);
  const inside = onPage.filter((line) => {
    const middle = line.y - line.size * 0.32;
    return middle > y0 && middle < y1 && line.x0 < shape.x1 && line.x1 > shape.x0;
  });
  if (height > pdf.pageHeight * 0.35 || (width < 8 && height > 40)) return { type: "art" as const, inside };
  if (height >= 6 && width > 60 && inside.length > 0) return { type: "band" as const, inside };
  const first = onPage[0];
  const last = onPage.at(-1);
  if (height <= 4.5 && width >= 12 && first && last && y1 >= first.y - first.size - 30 && y0 <= last.y + 16) return { type: "rule" as const, inside };
  return { type: "art" as const, inside };
}

function pageArt(pdf: StylePdf, lines: Line[]) {
  return visibleShapes(pdf)
    .filter((placed) => placed.shape.page === 0 && classify(pdf, lines, placed).type === "art")
    .filter(({ shape }) => shape.x1 - shape.x0 > 6 || shape.y1 - shape.y0 > 6)
    .map(({ shape }) => ({ d: shape.d, fill: shape.fill, stroke: shape.stroke, lineWidth: shape.lineWidth }));
}

function anchors(placed: Placed, line: Line, box: Box) {
  const { shape } = placed;
  const start = line.marker?.x ?? line.x0;
  const width = shape.x1 - shape.x0;
  const textWidth = line.x1 - start;
  const page = (x: number): Anchor => ({ at: "page", x });
  if (shape.x0 >= line.x1 + 2) return { x0: { at: "textEnd", x: shape.x0 - line.x1 } as Anchor, x1: page(shape.x1) };
  if (shape.x1 <= start - 2) return { x0: page(shape.x0), x1: { at: "textStart", x: shape.x1 - start } as Anchor };
  if (width < box.width * 0.9 && Math.abs(shape.x0 - start) < 3 && Math.abs(width - textWidth) < 6) {
    return { x0: { at: "textStart", x: shape.x0 - start } as Anchor, x1: { at: "textEnd", x: shape.x1 - line.x1 } as Anchor };
  }
  if (width < Math.min(120, box.width * 0.4)) {
    const center = (shape.x0 + shape.x1) / 2;
    if (Math.abs(center - (start + line.x1) / 2) < 4) return { x0: { at: "textCenter", x: -width / 2 } as Anchor, x1: { at: "textCenter", x: width / 2 } as Anchor };
    if (Math.abs(shape.x0 - start) < 6) return { x0: { at: "textStart", x: shape.x0 - start } as Anchor, x1: { at: "textStart", x: shape.x1 - start } as Anchor };
  }
  return { x0: page(shape.x0), x1: page(shape.x1) };
}

function attachShapes(
  pdf: StylePdf,
  lines: Line[],
  box: Box,
  blocks: Record<string, BlockSpec>,
  labeled: Labeled[],
  headings: Line[],
) {
  const kindOf = new Map(labeled.map((item) => [item.line, item.kind]));
  const placed = visibleShapes(pdf).map((item) => ({ ...item, ...classify(pdf, lines, item) }));
  const deco = (item: Placed, line: Line, endLine: Line | null): Deco => {
    const end = endLine && endLine !== line ? endLine : null;
    return {
      endKind: end ? kindOf.get(end) ?? null : null,
      top: item.y0 - line.y,
      bottom: item.y1 - (end ?? line).y,
      ...anchors(item, line, box),
      fill: item.shape.fill ?? (item.y1 - item.y0 <= 4.5 ? item.shape.stroke : null),
      stroke: item.shape.fill || item.y1 - item.y0 <= 4.5 ? null : item.shape.stroke,
      lineWidth: item.shape.lineWidth,
    };
  };
  const push = (kind: string, value: Deco) => {
    const block = blocks[kind];
    if (!block) return;
    if (block.decos.some((item) => Math.abs(item.top - value.top) < 1 && Math.abs(item.bottom - value.bottom) < 1 && item.x0.at === value.x0.at && Math.abs(item.x0.x - value.x0.x) < 2)) return;
    block.decos.push(value);
  };

  // Rules repeated at the same offset from several headings belong to the heading style.
  const headingRules = new Map<Line, typeof placed>();
  for (const heading of headings) {
    headingRules.set(heading, placed.filter((item) => item.type !== "art" && item.shape.page === heading.page && item.y0 - heading.y > -30 && item.y1 - heading.y < 16));
  }
  const offsets = new Map<number, Set<Line>>();
  for (const [heading, items] of headingRules) {
    for (const item of items) {
      const key = Math.round((item.y0 - heading.y) / 2);
      for (const near of [key - 1, key, key + 1]) {
        if (!offsets.has(near)) offsets.set(near, new Set());
        offsets.get(near)!.add(heading);
      }
    }
  }
  const needed = headings.length <= 1 ? 1 : Math.max(2, Math.ceil(headings.length * 0.6));
  const isPattern = (item: Placed, heading: Line) => (offsets.get(Math.round((item.y0 - heading.y) / 2))?.size ?? 0) >= needed;

  const used = new Set<Placed>();
  let exemplar: Line | null = null;
  let best = 0;
  for (const [heading, items] of headingRules) {
    const matching = items.filter((item) => isPattern(item, heading));
    matching.forEach((item) => used.add(item));
    // Prefer a later heading: rules near the first one can belong to the page header.
    if (matching.length > 0 && (matching.length < best || best === 0 || heading !== headings[0])) {
      if (!exemplar || exemplar === headings[0] || matching.length > best) {
        exemplar = heading;
        best = matching.length;
      }
    }
  }
  if (exemplar) {
    for (const item of headingRules.get(exemplar)!.filter((entry) => isPattern(entry, exemplar!))) push("heading", deco(item, exemplar, null));
  }
  // Rules above the first heading that belong to the header are not part of the heading style.
  if (headings[0] && exemplar !== headings[0]) {
    for (const item of headingRules.get(headings[0]) ?? []) {
      const offset = item.y0 - headings[0].y;
      if (!(blocks.heading?.decos ?? []).some((value) => Math.abs(value.top - offset) < 2.5)) used.delete(item);
    }
  }

  for (const item of placed) {
    if (item.type === "art" || used.has(item)) continue;
    const onPage = lines.filter((line) => line.page === item.shape.page && kindOf.has(line));
    if (onPage.length === 0) continue;
    if (item.type === "band") {
      const inside = item.inside.filter((line) => kindOf.has(line));
      if (inside.length === 0) continue;
      const kind = kindOf.get(inside[0])!;
      if (kind === "heading" || inside.length === 1) push(kind, deco(item, inside[0], null));
      else push(kind, deco(item, inside[0], inside.at(-1)!));
      continue;
    }
    // A rule follows the text above it, so it stays put when that text grows.
    const middle = (item.y0 + item.y1) / 2;
    const before = onPage.filter((line) => line.y - line.size * 0.35 < middle).sort((a, b) => b.y - a.y)[0];
    const after = onPage.filter((line) => !before || line.y > before.y).sort((a, b) => a.y - b.y)[0];
    const nearest = before && (!after || middle - before.y < 40) ? before : after;
    if (!nearest) continue;
    if (kindOf.get(nearest) === "heading") continue;
    push(kindOf.get(nearest)!, deco(item, nearest, null));
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}
