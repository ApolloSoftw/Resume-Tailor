import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { matchFont, parseFontName } from "./fonts";

export type RunFont = {
  family: string;
  label: string;
  exact: boolean;
  source: string;
  weight: number;
  italic: boolean;
};

/** Text drawn by the PDF, in points, measured from the top-left corner of its page. */
export type Run = {
  page: number;
  x: number;
  y: number;
  width: number;
  size: number;
  font: RunFont;
  color: string;
  text: string;
};

export type Shape = {
  page: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  fill: string | null;
  stroke: string | null;
  lineWidth: number;
  d: string;
};

export type StylePdf = {
  pageWidth: number;
  pageHeight: number;
  pageCount: number;
  runs: Run[];
  shapes: Shape[];
  images: number;
};

export const BULLET_GLYPHS = "•●○▪■◦‣∙·►▸➤✓❖◆◇*\\-–—";
const LEADING_BULLET = new RegExp(`^[${BULLET_GLYPHS}\\uF000-\\uF0FF]$`);
const MAX_PAGES = 3;

type Matrix = [number, number, number, number, number, number];
type Glyph = { unicode?: string; width?: number; isSpace?: boolean };

type GraphicsState = {
  ctm: Matrix;
  fill: string;
  stroke: string;
  lineWidth: number;
  font: RunFont | null;
  fontSize: number;
  charSpacing: number;
  wordSpacing: number;
  hScale: number;
  rise: number;
  leading: number;
  invisible: boolean;
};

const OP_NAME = new Map<number, string>(Object.entries(OPS).map(([name, code]) => [code as number, name]));

export async function readStylePdf(bytes: Uint8Array): Promise<StylePdf> {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, fontExtraProperties: true, verbosity: 0 });
  try {
    const pdf = await task.promise;
    const result: StylePdf = { pageWidth: 612, pageHeight: 792, pageCount: pdf.numPages, runs: [], shapes: [], images: 0 };
    for (let index = 0; index < Math.min(pdf.numPages, MAX_PAGES); index += 1) {
      const page = await pdf.getPage(index + 1);
      const operators = await page.getOperatorList();
      const viewport = page.getViewport({ scale: 1 });
      if (index === 0) {
        result.pageWidth = viewport.width;
        result.pageHeight = viewport.height;
      }
      readPage(result, index, operators.fnArray, operators.argsArray, viewport.transform as Matrix, (id) => {
        try {
          return page.commonObjs.get(id) as { name?: string; bold?: boolean; italic?: boolean; black?: boolean } | null;
        } catch {
          return null;
        }
      });
    }
    return result;
  } finally {
    await task.destroy().catch(() => undefined);
  }
}

function readPage(
  result: StylePdf,
  page: number,
  fnArray: number[],
  argsArray: unknown[],
  view: Matrix,
  fontObject: (id: string) => { name?: string; bold?: boolean; italic?: boolean; black?: boolean } | null,
) {
  const fonts = new Map<string, RunFont>();
  const stack: GraphicsState[] = [];
  let state: GraphicsState = {
    ctm: view,
    fill: "#000000",
    stroke: "#000000",
    lineWidth: 1,
    font: null,
    fontSize: 0,
    charSpacing: 0,
    wordSpacing: 0,
    hScale: 1,
    rise: 0,
    leading: 0,
    invisible: false,
  };
  let text: Matrix = [1, 0, 0, 1, 0, 0];
  let line: Matrix = [1, 0, 0, 1, 0, 0];

  const moveText = (x: number, y: number) => {
    line = multiply(line, [1, 0, 0, 1, x, y]);
    text = [...line] as Matrix;
  };
  const resolveFont = (id: string) => {
    let font = fonts.get(id);
    if (!font) {
      const object = fontObject(id);
      const parsed = parseFontName(object?.name || "Unknown");
      const match = matchFont(parsed.base, parsed.name);
      font = {
        ...match,
        source: parsed.name,
        weight: object?.black ? 900 : object?.bold ? Math.max(700, parsed.weight) : parsed.weight,
        italic: parsed.italic || Boolean(object?.italic),
      };
      fonts.set(id, font);
    }
    return font;
  };
  const showText = (glyphs: unknown[]) => {
    const { font, fontSize, hScale, rise } = state;
    if (!font) return;
    let advance = 0;
    let segment = "";
    let segmentStart = 0;
    let bulletSplit = false;
    const emit = () => {
      const value = segment;
      segment = "";
      if (!value.trim() || state.invisible) return;
      const matrix = multiply(state.ctm, text);
      const origin = apply(matrix, segmentStart, rise);
      const unit = apply(matrix, segmentStart + 1, rise);
      const up = apply(matrix, segmentStart, rise + 1);
      const scaleX = Math.hypot(unit.x - origin.x, unit.y - origin.y);
      const size = Math.abs(fontSize) * Math.hypot(up.x - origin.x, up.y - origin.y);
      result.runs.push({
        page,
        x: origin.x,
        y: origin.y,
        width: (advance - segmentStart) * scaleX,
        size: round(size),
        font,
        color: state.fill,
        text: value,
      });
    };
    for (const item of glyphs) {
      if (typeof item === "number") {
        advance += (-item * fontSize * hScale) / 1000;
        continue;
      }
      const glyph = item as Glyph;
      const unicode = glyph.unicode ?? "";
      // Split a leading bullet from its text so the hanging indent can be measured.
      if (bulletSplit && unicode.trim()) {
        bulletSplit = false;
        segmentStart = advance;
      }
      segment += unicode;
      advance += (((glyph.width ?? 0) * fontSize) / 1000 + state.charSpacing + (glyph.isSpace ? state.wordSpacing : 0)) * hScale;
      if (segment.length === 1 && LEADING_BULLET.test(segment) && segmentStart === 0) {
        emit();
        bulletSplit = true;
      }
    }
    emit();
    text = multiply(text, [1, 0, 0, 1, advance, 0]);
  };

  for (let index = 0; index < fnArray.length; index += 1) {
    const name = OP_NAME.get(fnArray[index]) ?? "";
    const args = (argsArray[index] ?? []) as unknown[];
    if (name === "save") stack.push({ ...state });
    else if (name === "restore") state = stack.pop() ?? state;
    else if (name === "transform") {
      const matrix = matrixOf(args);
      if (matrix) state.ctm = multiply(state.ctm, matrix);
    } else if (name === "paintFormXObjectBegin") {
      stack.push({ ...state });
      const matrix = matrixOf(args[0]);
      if (matrix) state.ctm = multiply(state.ctm, matrix);
    } else if (name === "paintFormXObjectEnd") state = stack.pop() ?? state;
    else if (name === "beginText") {
      text = [1, 0, 0, 1, 0, 0];
      line = [1, 0, 0, 1, 0, 0];
    } else if (name === "setTextMatrix") {
      const matrix = matrixOf(args.length === 1 ? args[0] : args);
      if (matrix) {
        text = matrix;
        line = [...matrix] as Matrix;
      }
    } else if (name === "moveText") moveText(Number(args[0]), Number(args[1]));
    else if (name === "setLeadingMoveText") {
      state.leading = -Number(args[1]);
      moveText(Number(args[0]), Number(args[1]));
    } else if (name === "setLeading") state.leading = Number(args[0]);
    else if (name === "nextLine") moveText(0, -state.leading);
    else if (name === "setFont") {
      state.font = resolveFont(String(args[0]));
      state.fontSize = Number(args[1]);
    } else if (name === "setCharSpacing") state.charSpacing = Number(args[0]);
    else if (name === "setWordSpacing") state.wordSpacing = Number(args[0]);
    else if (name === "setHScale") state.hScale = Number(args[0]) / 100;
    else if (name === "setTextRise") state.rise = Number(args[0]);
    else if (name === "setTextRenderingMode") state.invisible = Number(args[0]) === 3;
    else if (name === "setFillRGBColor") state.fill = cssColor(args) ?? state.fill;
    else if (name === "setStrokeRGBColor") state.stroke = cssColor(args) ?? state.stroke;
    else if (name === "setLineWidth") state.lineWidth = Number(args[0]);
    else if (name === "showText") showText((args[0] as unknown[]) ?? []);
    else if (name === "constructPath") readPath(result, page, args, state);
    else if (/^paint(Inline)?Image(Mask)?XObject/.test(name)) result.images += 1;
  }
}

function readPath(result: StylePdf, page: number, args: unknown[], state: GraphicsState) {
  const paint = OP_NAME.get(Number(args[0])) ?? "";
  const fills = /^(fill|eoFill|fillStroke|eoFillStroke|closeFillStroke|closeEOFillStroke)$/.test(paint);
  const strokes = /^(stroke|closeStroke|fillStroke|eoFillStroke|closeFillStroke|closeEOFillStroke)$/.test(paint);
  if (!fills && !strokes) return;
  const data = (args[1] as ArrayLike<number>[] | undefined)?.[0];
  if (!data) return;
  const scale = Math.hypot(state.ctm[0], state.ctm[1]) || 1;
  let points: number[] = [];
  let d = "";
  const flush = () => {
    if (points.length >= 4) {
      const xs = points.filter((_, index) => index % 2 === 0);
      const ys = points.filter((_, index) => index % 2 === 1);
      result.shapes.push({
        page,
        x0: Math.min(...xs),
        y0: Math.min(...ys),
        x1: Math.max(...xs),
        y1: Math.max(...ys),
        fill: fills ? state.fill : null,
        stroke: strokes ? state.stroke : null,
        lineWidth: strokes ? state.lineWidth * scale : 0,
        d: d.trim(),
      });
    }
    points = [];
    d = "";
  };
  let cursor = 0;
  const take = (count: number) => {
    const out: number[] = [];
    for (let pair = 0; pair < count; pair += 1) {
      const point = apply(state.ctm, data[cursor], data[cursor + 1]);
      cursor += 2;
      points.push(point.x, point.y);
      out.push(round(point.x), round(point.y));
    }
    return out.join(" ");
  };
  while (cursor < data.length) {
    const command = data[cursor];
    cursor += 1;
    if (command === 0) {
      flush();
      d += `M ${take(1)} `;
    } else if (command === 1) d += `L ${take(1)} `;
    else if (command === 2) d += `C ${take(3)} `;
    else if (command === 3) d += `Q ${take(2)} `;
    else if (command === 4) d += "Z ";
    else break;
  }
  flush();
}

function matrixOf(value: unknown): Matrix | null {
  if (!value || typeof value !== "object") return null;
  const source = value as Record<number, unknown>;
  const matrix = [0, 1, 2, 3, 4, 5].map((key) => source[key]);
  return matrix.every((part) => typeof part === "number") ? (matrix as Matrix) : null;
}

/** `multiply(a, b)` applies `b` first and then `a`. */
function multiply(a: Matrix, b: Matrix): Matrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}

function apply(matrix: Matrix, x: number, y: number) {
  return { x: matrix[0] * x + matrix[2] * y + matrix[4], y: matrix[1] * x + matrix[3] * y + matrix[5] };
}

function cssColor(args: unknown[]): string | null {
  const [first] = args;
  if (typeof first === "string" && /^#[0-9a-f]{6}$/i.test(first)) return first.toLowerCase();
  if (args.length >= 3 && args.slice(0, 3).every((part) => typeof part === "number")) {
    return `#${args
      .slice(0, 3)
      .map((part) => Math.max(0, Math.min(255, Math.round(Number(part) <= 1 ? Number(part) * 255 : Number(part)))).toString(16).padStart(2, "0"))
      .join("")}`;
  }
  return null;
}

function round(value: number) {
  return Math.round(value * 100) / 100;
}
