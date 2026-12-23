import { existsSync, readdirSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import type { BlockSpec, BulletSpec, SectionKey, StyleSpec } from "./analyze";
import { cssFamily, fontFaceCss } from "./fonts";
import type { TextStyle } from "./lines";
import type { Part, Token } from "./tokens";

/** Rich text for one value: `html` is already escaped. */
export type Value = { html: string };

export type Segment = { html: string; style: TextStyle };

export type OutputBlock = {
  kind: string;
  spec: BlockSpec;
  left: Segment[];
  right?: Segment[];
  bullet?: BulletSpec | null;
  uppercase?: boolean;
  keepWithNext?: boolean;
};

const PX = 4 / 3;

export function esc(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function styleCss(style: TextStyle) {
  return `font-family:${cssFamily(style.family)};font-weight:${style.weight};font-style:${style.italic ? "italic" : "normal"};font-size:${style.size}pt;color:${style.color}`;
}

function span(segment: Segment) {
  return `<span style="${styleCss(segment.style)}">${segment.html}</span>`;
}

/** Bracketed text in a sample marks something to fill in, so it is never printed. */
export function withoutPlaceholders(text: string) {
  if (!/[[\]]/.test(text)) return text;
  const rest = text.replace(/\[[^\]]*\]?|\]/g, "");
  return /[A-Za-z0-9]/.test(rest) ? rest : "";
}

/**
 * Fills a line template. A part whose value is empty is left out together with its
 * separator, and a label such as "Email:" is dropped with the value it introduces.
 */
export function fillParts(parts: Part[], value: (token: Token, part: Part) => Value | null): Segment[] {
  const out: Segment[] = [];
  let pending: Segment | null = null;
  const used = new Set<Token>();
  for (const part of parts) {
    if (part.token === "literal") {
      const text = withoutPlaceholders(part.text);
      pending = text ? { html: esc(`${out.length ? part.sep : ""}${text}`), style: part.style } : null;
      continue;
    }
    // Each value is printed once, even if the sample line has two places for it.
    const filled = used.has(part.token) ? null : value(part.token, part);
    if (!filled || !filled.html) {
      pending = null;
      continue;
    }
    if (pending) out.push(pending);
    else if (out.length) out.push({ html: esc(part.sep || " "), style: part.style });
    pending = null;
    used.add(part.token);
    out.push({ html: filled.html, style: part.style });
  }
  return out;
}

function gapBetween(spec: StyleSpec, previous: string | null, kind: string, block: BlockSpec) {
  if (previous === null) return spec.gaps["^>name"] ?? block.style.size;
  const direct = spec.gaps[`${previous}>${kind}`];
  if (direct !== undefined) return direct;
  const family = kind.split(":")[0];
  if (previous === "heading") {
    const afterHeading = Object.entries(spec.gaps).filter(([key]) => key.startsWith("heading>")).map(([, value]) => value);
    if (afterHeading.length) return Math.min(...afterHeading);
  }
  const general = spec.gaps[`*>${kind}`];
  if (general !== undefined) return general;
  const sibling = spec.gaps[`*>${family}:0`] ?? spec.gaps[`*>${family}`];
  if (sibling !== undefined) return sibling;
  const line = block.leading ?? block.style.size * 1.3;
  return family === "heading" || kind === "job:0" || kind === "edu:0" ? line * 1.7 : line;
}

function blockHtml(spec: StyleSpec, block: OutputBlock, previous: string | null) {
  const { kind, spec: layout } = block;
  const gap = gapBetween(spec, previous, kind, layout);
  const leading = layout.leading ?? Math.round(layout.style.size * 1.25 * 100) / 100;
  const css = [styleCss(layout.style), `line-height:${leading}pt`, `text-align:${layout.justify ? "justify" : layout.align}`];
  let marker = "";
  if (block.bullet) {
    const { markerX, textX, glyph, style } = block.bullet;
    css.push(`padding-left:${markerX + textX}pt`, `text-indent:${-textX}pt`);
    marker = `<span class="mk" style="width:${textX}pt;${styleCss(style)}">${esc(glyph)}</span>`;
  } else if (layout.indent) css.push(`padding-left:${layout.indent}pt`);
  if (block.uppercase) css.push("text-transform:uppercase");
  if (block.keepWithNext) css.push("break-after:avoid");

  const attributes = [`class="b"`, `data-k="${kind}"`, `data-gap="${gap}"`, `style="${css.join(";")}"`];
  if (layout.decos.length) attributes.push(`data-decos="${esc(JSON.stringify(layout.decos))}"`);
  const sample = layout.sample;
  const family = layout.style.family;
  const exact = !spec.fonts.some((font) => font.family === family && !font.exact);
  if (sample && exact && /^(name|headline|heading|contact)/.test(kind) && sample.text.length >= 4) {
    attributes.push(`data-sample="${esc(JSON.stringify({ ...sample, style: layout.style }))}"`);
  }

  const left = `${marker}<i class="m s"></i><span class="t">${block.left.map(span).join("")}</span><i class="m e"></i>`;
  if (block.right?.length) {
    return `<div ${attributes.join(" ")}><div class="row"><div class="l">${left}</div><div class="r">${block.right.map(span).join("")}</div></div></div>`;
  }
  return `<div ${attributes.join(" ")}>${left}</div>`;
}

function artSvg(spec: StyleSpec) {
  if (spec.art.length === 0) return "";
  const { width, height } = spec.page;
  const paths = spec.art
    .map((item) => `<path d="${item.d}" fill="${item.fill ?? "none"}" stroke="${item.stroke ?? "none"}" stroke-width="${item.lineWidth || 0}" />`)
    .join("");
  return `<svg class="art" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">${paths}</svg>`;
}

export function documentHtml(spec: StyleSpec, blocks: OutputBlock[]) {
  const families = new Set<string>();
  const collect = (segments: Segment[] | undefined) => segments?.forEach((segment) => families.add(segment.style.family));
  for (const block of blocks) {
    families.add(block.spec.style.family);
    collect(block.left);
    collect(block.right);
    if (block.bullet) families.add(block.bullet.style.family);
  }
  const { page } = spec;
  let previous: string | null = null;
  const body = blocks
    .map((block) => {
      const html = blockHtml(spec, block, previous);
      previous = block.kind;
      return html;
    })
    .join("\n");
  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
${fontFaceCss(families)}
@page { size: ${page.width}pt ${page.height}pt; margin: 0; }
html, body { margin: 0; padding: 0; width: ${page.width}pt; }
* { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.page { position: relative; z-index: 0; box-sizing: border-box; width: ${page.width}pt; padding: ${page.top}pt ${page.right}pt ${page.bottom}pt ${page.left}pt; box-decoration-break: clone; -webkit-box-decoration-break: clone; }
.art { position: fixed; left: 0; top: 0; width: ${page.width}pt; height: ${page.height}pt; }
.b { position: relative; margin: 0; padding: 0; white-space: pre-wrap; overflow-wrap: break-word; }
.row { display: flex; justify-content: space-between; align-items: baseline; gap: 8pt; }
.l { flex: 1 1 auto; min-width: 0; }
.r { flex: 0 0 auto; white-space: pre; text-align: right; }
.m { display: inline-block; width: 0; height: 0; vertical-align: baseline; }
.mk { display: inline-block; text-indent: 0; white-space: pre; line-height: inherit; }
.d { position: absolute; z-index: -1; box-sizing: border-box; }
strong { font-weight: 700; }
a { color: inherit; text-decoration: none; white-space: nowrap; }
@media print {
  .b, .row { break-inside: avoid; }
  .b[data-k="heading"], .b[data-k^="job:"], .b[data-k^="edu:0"] { break-after: avoid; }
  .b { orphans: 2; widows: 2; }
}
</style>
</head>
<body>
${artSvg(spec)}
<div class="page">
${body}
</div>
</body>
</html>`;
}

/**
 * Runs in the browser. Sets letter spacing from the sample text, moves every block so its
 * first baseline sits the measured distance below the previous one, then draws rules.
 */
const LAYOUT_SCRIPT = `(async (PX) => {
  await document.fonts.ready;
  const blocks = [...document.querySelectorAll(".b")];
  const canvas = document.createElement("canvas").getContext("2d");
  for (const el of blocks) {
    if (!el.dataset.sample) continue;
    const sample = JSON.parse(el.dataset.sample);
    const style = sample.style;
    const font = (style.italic ? "italic " : "") + style.weight + " " + style.size * PX + "px 'rt-" + style.family + "'";
    await document.fonts.load(font, sample.text);
    canvas.font = font;
    const spacing = (sample.width - canvas.measureText(sample.text).width / PX) / Math.max(1, sample.text.length - 1);
    if (Math.abs(spacing) < 0.35 || spacing < -0.8 || spacing > 6) continue;
    el.querySelectorAll(".t span").forEach((node) => { node.style.letterSpacing = spacing + "pt"; });
  }
  const baseline = (el, end) => el.querySelector(end ? ".m.e" : ".m.s").getBoundingClientRect().bottom;
  const page = document.querySelector(".page");
  const contentTop = page.getBoundingClientRect().top + parseFloat(getComputedStyle(page).paddingTop);
  let previous = null;
  for (const el of blocks) {
    const target = (previous === null ? contentTop : previous) + Number(el.dataset.gap) * PX;
    el.style.marginTop = (target - baseline(el, false)) + "px";
    previous = baseline(el, true);
  }
  const pageLeft = page.getBoundingClientRect().left;
  blocks.forEach((el, index) => {
    if (!el.dataset.decos) return;
    const box = el.getBoundingClientRect();
    const first = baseline(el, false);
    const range = document.createRange();
    range.selectNodeContents(el.querySelector(".t"));
    const rects = [...range.getClientRects()].filter((rect) => rect.width > 0);
    const textStart = rects.length ? Math.min(...rects.map((rect) => rect.left)) : box.left;
    const textEnd = rects.length ? Math.max(...rects.map((rect) => rect.right)) : box.left;
    const x = (anchor) => anchor.at === "page" ? pageLeft + anchor.x * PX
      : anchor.at === "textStart" ? textStart + anchor.x * PX
      : anchor.at === "textEnd" ? textEnd + anchor.x * PX
      : (textStart + textEnd) / 2 + anchor.x * PX;
    for (const deco of JSON.parse(el.dataset.decos)) {
      // When text wraps, rules under it follow the last line and rules above it the first.
      let start = first;
      let last = baseline(el, true);
      if (deco.endKind) {
        const end = blocks.slice(index).find((node) => node.dataset.k === deco.endKind);
        if (end) last = baseline(end, true);
      } else if (deco.top > 0) start = last;
      else if (deco.bottom <= 0) last = first;
      const left = x(deco.x0);
      const width = x(deco.x1) - left;
      if (width <= 0.5) continue;
      const top = start + deco.top * PX;
      const height = Math.max(0.5 * PX, last + deco.bottom * PX - top);
      const node = document.createElement("div");
      node.className = "d";
      node.style.left = (left - box.left) + "px";
      node.style.top = (top - box.top) + "px";
      node.style.width = width + "px";
      node.style.height = height + "px";
      if (deco.fill) node.style.background = deco.fill;
      if (deco.stroke) node.style.border = Math.max(0.5, deco.lineWidth) + "pt solid " + deco.stroke;
      el.appendChild(node);
    }
  });
})`;

export async function renderPdf(spec: StyleSpec, blocks: OutputBlock[]) {
  const html = documentHtml(spec, blocks);
  const playwright = await import("playwright");
  const executablePath = chromiumExecutable();
  const browser = await playwright.chromium.launch(executablePath ? { headless: true, executablePath } : { headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: Math.ceil(spec.page.width * PX), height: Math.ceil(spec.page.height * PX) } });
    await page.emulateMedia({ media: "print" });
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(`${LAYOUT_SCRIPT}(${PX})`);
    const pdf = await page.pdf({
      width: `${spec.page.width / 72}in`,
      height: `${spec.page.height / 72}in`,
      printBackground: true,
      margin: { top: "0in", right: "0in", bottom: "0in", left: "0in" },
    });
    return Buffer.from(pdf);
  } finally {
    await browser.close();
  }
}

export function sectionTitle(spec: StyleSpec, key: SectionKey, fallback: string) {
  const found = spec.sections.find((section) => section.key === key);
  if (found) return found.title;
  return spec.uppercaseHeadings ? fallback.toUpperCase() : fallback;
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
