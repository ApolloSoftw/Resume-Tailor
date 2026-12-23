import type { Run, Shape, StylePdf } from "./read";
import { BULLET_GLYPHS } from "./read";

export type TextStyle = { family: string; weight: number; italic: boolean; size: number; color: string };

export type Line = {
  page: number;
  y: number;
  x0: number;
  x1: number;
  size: number;
  text: string;
  /** Style of each character of `text`. */
  chars: TextStyle[];
  /** Start of a right-hand column inside `text`, or -1. */
  column: number;
  style: TextStyle;
  marker: { glyph: string; x: number; textX: number; style: TextStyle } | null;
  sample: { text: string; width: number } | null;
};

const BULLET = new RegExp(`^[${BULLET_GLYPHS}\\uF000-\\uF0FF]$`);
const WINGDINGS: Record<string, string> = { "\uF06C": "●", "\uF06E": "■", "\uF076": "❖", "\uF0A7": "▪", "\uF0B7": "•", "\uF0D8": "➢", "\uF0FC": "✓" };

export function buildLines(pdf: StylePdf): Line[] {
  const runs = [...pdf.runs].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  const rows: Run[][] = [];
  for (const run of runs) {
    const row = rows.at(-1);
    const head = row?.[0];
    if (row && head && head.page === run.page && Math.abs(run.y - head.y) <= Math.max(1.6, Math.min(run.size, head.size) * 0.3)) row.push(run);
    else rows.push([run]);
  }
  const lines = rows.map((row) => buildLine(row.sort((a, b) => a.x - b.x))).filter((line): line is Line => line !== null);
  return markDrawnBullets(pdf, lines);
}

/** Some PDFs draw list bullets as small filled shapes instead of text. */
function markDrawnBullets(pdf: StylePdf, lines: Line[]) {
  const used = new Set<Shape>();
  for (const line of lines) {
    if (line.marker) continue;
    const shape = pdf.shapes.find((item) => {
      const width = item.x1 - item.x0;
      const height = item.y1 - item.y0;
      const middle = (item.y0 + item.y1) / 2;
      return (
        item.page === line.page &&
        item.fill !== null &&
        width > 1.2 && width < 8 && Math.abs(width - height) < 1.5 &&
        item.x1 <= line.x0 - 1 && line.x0 - item.x1 < 24 &&
        middle > line.y - line.size * 0.75 && middle < line.y - line.size * 0.05
      );
    });
    if (!shape) continue;
    used.add(shape);
    line.marker = { glyph: shape.d.includes("C") ? "•" : "▪", x: shape.x0 - 1, textX: line.x0, style: { ...line.style, weight: 400, italic: false, color: shape.fill! } };
  }
  pdf.shapes = pdf.shapes.filter((shape) => !used.has(shape));
  return lines;
}

function styleOf(run: Run): TextStyle {
  return {
    family: run.font.family,
    weight: run.font.weight,
    italic: run.font.italic,
    size: Math.round(run.size * 10) / 10,
    color: run.color,
  };
}

function buildLine(row: Run[]): Line | null {
  let marker: Line["marker"] = null;
  let parts = row;
  const first = parts[0];
  if (parts.length > 1 && BULLET.test(first.text.trim())) {
    const symbol = first.text.trim();
    const glyph = WINGDINGS[symbol] ?? (/[\uF000-\uF0FF]/.test(symbol) ? "•" : symbol);
    parts = parts.slice(1);
    marker = { glyph, x: first.x, textX: parts[0].x, style: styleOf(first) };
  }
  let text = "";
  const chars: TextStyle[] = [];
  let column = -1;
  let end = parts[0].x;
  const tracking = letterTracking(parts);
  const push = (value: string, style: TextStyle) => {
    text += value;
    for (let index = 0; index < value.length; index += 1) chars.push(style);
  };
  for (const run of parts) {
    const style = styleOf(run);
    const value = run.text.replace(/[\uE000-\uF8FF]/g, "").replace(/\u00a0/g, " ");
    if (!value) continue;
    const gap = run.x - end;
    if (text) {
      if (column < 0 && gap > Math.max(30, run.size * 2.8)) {
        push(" ", style);
        column = text.length;
      } else if (gap > tracking + run.size * 0.17 && !/\s$/.test(text) && !/^\s/.test(value)) {
        push(" ".repeat(Math.min(6, Math.max(1, Math.round(gap / (run.size * 0.27))))), style);
      }
    }
    push(value, style);
    end = run.x + run.width;
  }
  const leading = text.length - text.trimStart().length;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const kept = chars.slice(leading, leading + trimmed.length);
  const style = dominantStyle(trimmed, kept);
  const uniform = parts.every((run) => run.font.family === style.family && run.font.weight === style.weight);
  return {
    page: parts[0].page,
    y: parts[0].y,
    x0: parts[0].x,
    x1: Math.max(...parts.map((run) => run.x + run.width)),
    size: Math.max(...parts.map((run) => Math.round(run.size * 10) / 10)),
    text: trimmed,
    chars: kept,
    column: column >= 0 ? Math.max(0, column - leading) : -1,
    style,
    marker,
    sample: uniform && column < 0 && !marker ? { text: trimmed, width: end - parts[0].x } : null,
  };
}

/** Extra space between letters, for text placed one tracked glyph at a time. */
function letterTracking(parts: Run[]) {
  const gaps: number[] = [];
  for (let index = 1; index < parts.length; index += 1) {
    const previous = parts[index - 1];
    if (previous.text.trim().length === 1 && parts[index].text.trim().length === 1) gaps.push(parts[index].x - previous.x - previous.width);
  }
  if (gaps.length < 3 || gaps.length < parts.length * 0.6) return 0;
  return Math.max(0, median(gaps) ?? 0);
}

export function dominantStyle(text: string, chars: TextStyle[], start = 0, end = text.length): TextStyle {
  const counts = new Map<string, { count: number; style: TextStyle }>();
  for (let index = start; index < end; index += 1) {
    const style = chars[index];
    if (!style || !/\S/.test(text[index] ?? "")) continue;
    const key = `${style.family}|${style.weight}|${style.italic}|${style.size}|${style.color}`;
    const entry = counts.get(key) ?? { count: 0, style };
    entry.count += /[A-Za-z0-9]/.test(text[index]) ? 1 : 0.2;
    counts.set(key, entry);
  }
  const best = [...counts.values()].sort((a, b) => b.count - a.count)[0];
  return best?.style ?? chars[start] ?? chars[0];
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}
