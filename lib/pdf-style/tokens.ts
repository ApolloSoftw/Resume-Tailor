import { dominantStyle, type Line, type TextStyle } from "./lines";

export type Token =
  | "name"
  | "headline"
  | "email"
  | "phone"
  | "location"
  | "linkedin"
  | "role"
  | "company"
  | "dates"
  | "degree"
  | "major"
  | "credential"
  | "school"
  | "subject"
  | "literal"
  | "skip";

export type Part = { token: Token; text: string; sep: string; style: TextStyle };

type Piece = { start: number; end: number };

const DATE_SOURCE =
  "(?:\\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?,?\\s*(?:(?:19|20)\\d{2}|yyyy)|\\bmonth\\s+(?:yyyy|year)|\\bmm[\\s/]*yyyy|\\b\\d{1,2}/(?:19|20)\\d{2}|\\b(?:19|20)\\d{2}\\b|\\byyyy\\b|\\bpresent\\b|\\b(?:graduation|start|end) (?:month|year|date)\\b|\\b(?:employment )?dates?\\b(?=\\s*\\])|\\bmon(?:th)?[\\s/]+(?:yyyy|yy|year)\\b|\\bmm[\\s/]*yy\\b|\\b20xx\\b)";
const DATE = new RegExp(DATE_SOURCE, "i");
const DATE_ALL = new RegExp(DATE_SOURCE, "gi");

const ROLE = /\b(title|engineer|developer|manager|lead|architect|analyst|designer|consultant|intern|director|specialist|administrator|scientist|position|role|officer|coordinator|associate|president|founder|owner|programmer)\b/i;
const COMPANY = /\b(company|employer|organi[sz]ation|inc|llc|ltd|corp|corporation|bank|labs?|solutions|technologies|group|analytics|university|systems|consulting|agency|hospital|health|software)\b/i;
const LOCATION = /^\[?(city|location)\b|,\s*(state\b|[A-Z]{2}\b)\]?\.?,?$|^remote$/;
const SCHOOL = /university|college|institute|school|academy/i;
const DEGREE = /degree|bachelor|master|associate|doctor|diploma|certificate|\bb\.?s\.?c?\b|\bm\.?s\.?c?\b|\bb\.?a\.?\b|\bm\.?b\.?a\b|\bph\.?d\b/i;

export function hasDate(value: string) {
  return DATE.test(value);
}

export function isDateOnly(value: string) {
  if (!DATE.test(value)) return false;
  return value.replace(DATE_ALL, "").replace(/\b(to|current|expected)\b|[–—\-.,/()[\]\s]/gi, "").length < 3;
}

export function dateSeparator(value: string) {
  return /\S(\s*[–—-]\s*|\s+to\s+)\S/.exec(value)?.[1] ?? " – ";
}

function part(line: Line, piece: Piece, sep: string, token: Token): Part {
  return { token, text: line.text.slice(piece.start, piece.end), sep, style: dominantStyle(line.text, line.chars, piece.start, piece.end) };
}

/** Splits `line.text[start, end)` on visible separators and keeps each separator. */
function split(line: Line, start: number, end: number, separator: RegExp) {
  const value = line.text.slice(start, end);
  const pieces: Array<Piece & { sep: string }> = [];
  let last = 0;
  let sep = "";
  for (const match of value.matchAll(separator)) {
    const index = match.index ?? 0;
    pieces.push({ start: start + last, end: start + index, sep });
    sep = match[0];
    last = index + match[0].length;
  }
  pieces.push({ start: start + last, end, sep });
  return pieces.filter((piece) => line.text.slice(piece.start, piece.end).trim());
}

function columns(line: Line): Array<[number, number]> {
  if (line.column < 0) return [[0, line.text.length]];
  return [
    [0, line.text.slice(0, line.column).trimEnd().length],
    [line.column, line.text.length],
  ];
}

export function contactParts(line: Line): Part[] {
  const parts: Part[] = [];
  for (const [start, end] of columns(line)) {
    for (const piece of split(line, start, end, /\s*[|•·◆⋄‖]\s*|\s{4,}/g)) {
      const value = line.text.slice(piece.start, piece.end);
      const label = /^(e-?mail|phone|mobile|linkedin|location)\s*:\s*/i.exec(value);
      const inner = label ? { start: piece.start + label[0].length, end: piece.end } : piece;
      const text = line.text.slice(inner.start, inner.end);
      let token: Token = "skip";
      if (/@|e-?mail/i.test(text)) token = "email";
      else if (/linkedin/i.test(text)) token = "linkedin";
      else if (/github|portfolio|website|www\.|https?:/i.test(text)) token = "skip";
      else if (/phone|mobile|\+?\(?\d[\d().\s-]{6,}\d/i.test(text)) token = "phone";
      else if (/city|state|location|address|remote|,/i.test(text)) token = "location";
      if (token === "skip") continue;
      const built = part(line, inner, piece.sep, token);
      if (label) parts.push({ ...part(line, { start: piece.start, end: inner.start }, piece.sep, "literal") }, { ...built, sep: "" });
      else parts.push(built);
    }
  }
  return parts;
}

function refine(line: Line, pieces: Array<Piece & { sep: string }>) {
  const out: Array<Piece & { sep: string }> = [];
  for (const piece of pieces) {
    const value = line.text.slice(piece.start, piece.end);
    if (isDateOnly(value)) {
      out.push(piece);
      continue;
    }
    // "Company, Aug 2024 – Present"
    const date = DATE.exec(value);
    if (date && date.index > 0 && isDateOnly(value.slice(date.index))) {
      const head = value.slice(0, date.index).replace(/[\s,([\]–—-]+$/, "");
      if (head) {
        const headEnd = piece.start + head.length + (value[head.length] === "]" ? 1 : 0);
        out.push(...refine(line, [{ start: piece.start, end: headEnd, sep: piece.sep }]));
        out.push({ start: piece.start + date.index, end: piece.end, sep: line.text.slice(headEnd, piece.start + date.index) });
        continue;
      }
    }
    const dash = /\s+[–-]\s+/.exec(value);
    if (dash && !hasDate(value)) {
      out.push({ start: piece.start, end: piece.start + dash.index, sep: piece.sep });
      out.push({ start: piece.start + dash.index + dash[0].length, end: piece.end, sep: dash[0] });
      continue;
    }
    // "Regions Bank, Birmingham, AL"
    const place = /^(.+?)(,\s+)(\[?City,\s*State\]?|[A-Z][A-Za-z .'-]+,\s*[A-Z]{2}\b\.?,?)$/.exec(value);
    if (place) {
      const headEnd = piece.start + place[1].length;
      out.push({ start: piece.start, end: headEnd, sep: piece.sep });
      out.push({ start: headEnd + place[2].length, end: piece.end, sep: place[2] });
      continue;
    }
    out.push(piece);
  }
  return out;
}

export function jobParts(lines: Line[]) {
  const seen = new Set<Token>();
  const drafts = lines.map((line) =>
    columns(line).map(([start, end]) =>
      refine(line, split(line, start, end, /\s*[|•·◆⋄‖]\s*|\s+—\s+|\s{4,}/g)).map((piece) => {
        const value = line.text.slice(piece.start, piece.end);
        let token: Token | null = null;
        if (isDateOnly(value)) token = "dates";
        else if (LOCATION.test(value)) token = "location";
        else if (COMPANY.test(value) && !ROLE.test(value)) token = "company";
        else if (ROLE.test(value)) token = "role";
        else if (COMPANY.test(value)) token = "company";
        if (token) seen.add(token);
        return { piece, token };
      }),
    ),
  );
  return lines.map((line, index) => {
    const built = drafts[index].map((column) =>
      column.map(({ piece, token }) => {
        let resolved = token;
        if (!resolved) {
          resolved = !seen.has("company") && seen.has("role") ? "company" : !seen.has("role") ? "role" : !seen.has("company") ? "company" : "location";
          seen.add(resolved);
        }
        return part(line, piece, piece.sep, resolved);
      }),
    );
    return { left: built[0] ?? [], right: built[1] ?? [] };
  });
}

export function educationParts(lines: Line[]) {
  const seen = new Set<Token>();
  const drafts = lines.map((line) =>
    columns(line).map(([start, end]) =>
      split(line, start, end, /\s*[|•·◆⋄‖]\s*|\s+—\s+|\s+–\s+(?!\d)|\s{4,}/g)
        .flatMap((piece) => {
          const value = line.text.slice(piece.start, piece.end);
          const match = /^(.*?(?:degree|bachelor[^,|]*?|master[^,|]*?|b\.?s\.?c?|m\.?s\.?c?|b\.?a\.?|m\.?b\.?a\.?|ph\.?d\.?)\]?)(\s+in\s+)(.+)$/i.exec(value);
          if (!match) return [piece];
          const headEnd = piece.start + match[1].length;
          return [
            { start: piece.start, end: headEnd, sep: piece.sep },
            { start: headEnd + match[2].length, end: piece.end, sep: match[2] },
          ];
        })
        .map((piece) => {
          const value = line.text.slice(piece.start, piece.end);
          let token: Token | null = null;
          if (isDateOnly(value)) token = "dates";
          else if (SCHOOL.test(value)) token = "school";
          else if (DEGREE.test(value)) token = "degree";
          else if (/field of study|major/i.test(value) || /\s+in\s+$/i.test(piece.sep)) token = "major";
          else if (LOCATION.test(value)) token = "location";
          if (token) seen.add(token);
          return { piece, token };
        }),
    ),
  );
  return lines.map((line, index) => {
    const built = drafts[index].map((column) =>
      column.map(({ piece, token }) => {
        let resolved = token;
        if (!resolved) {
          resolved = !seen.has("school") ? "school" : !seen.has("major") ? "major" : "location";
          seen.add(resolved);
        }
        return part(line, piece, piece.sep, resolved);
      }),
    );
    // A degree without a separate major stands for both.
    const left = (built[0] ?? []).map((item) => (item.token === "degree" && !seen.has("major") ? { ...item, token: "credential" as Token } : item));
    return { left, right: built[1] ?? [] };
  });
}

export function wholeLine(line: Line, token: Token): Part[] {
  return [{ token, text: line.text, sep: "", style: line.style }];
}
