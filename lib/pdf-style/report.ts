import type { BlockSpec, StyleSpec } from "./analyze";
import { fontLabel } from "./fonts";

export type StyleReport = { items: Array<{ label: string; value: string }>; notes: string[] };

const WEIGHTS: Record<number, string> = { 100: "Thin", 200: "Extra Light", 300: "Light", 500: "Medium", 600: "Semi Bold", 700: "Bold", 800: "Extra Bold", 900: "Black" };

function describe(block: BlockSpec) {
  const { style, align, justify } = block;
  const face = [fontLabel(style.family), WEIGHTS[style.weight], style.italic ? "Italic" : ""].filter(Boolean).join(" ");
  const alignment = justify ? "justified" : align === "center" ? "centered" : `${align} aligned`;
  return `${face}, ${Math.round(style.size * 10) / 10} pt, ${alignment}, ${style.color}`;
}

function pageName(width: number, height: number) {
  if (Math.abs(width - 612) < 2 && Math.abs(height - 792) < 2) return "US Letter";
  if (Math.abs(width - 595.3) < 2 && Math.abs(height - 841.9) < 2) return "A4";
  return `${(width / 72).toFixed(2)} × ${(height / 72).toFixed(2)} in`;
}

function inches(value: number) {
  return (value / 72).toFixed(2);
}

export function styleReport(spec: StyleSpec): StyleReport {
  const { page } = spec;
  const items = [
    {
      label: "Page",
      value: `${pageName(page.width, page.height)}, margins ${inches(page.top)} in top, ${inches(page.left)} in left, ${inches(page.right)} in right`,
    },
  ];
  const add = (label: string, kind: string) => {
    const block = spec.blocks[kind];
    if (block) items.push({ label, value: describe(block) });
  };
  add("Name", "name");
  add("Headline", "headline");
  add("Contact", "contact:0");
  if (spec.kind === "resume") {
    add("Section headings", "heading");
    add("Summary", "summary");
    add("Skills", "skill");
    add("Job heading", "job:0");
    add("Experience text", "bullet");
    add("Education", "edu:0");
    items.push({
      label: "Bullets",
      value: spec.bullet ? `${spec.bullet.glyph} hanging indent` : spec.paragraphHighlights ? "None, highlights run as a paragraph" : "None",
    });
    const sections = spec.sections.map((section) => section.title || "Summary (no heading)");
    items.push({ label: "Section order", value: sections.join(" → ") });
  } else {
    add("Date", "date");
    add("Subject", "subject");
    add("Greeting", "greeting");
    add("Paragraphs", "paragraph");
    add("Closing", "closing");
    const order = spec.bodyOrder.map((kind) => kind.replace(/:\d+$/, "")).filter((kind, index, all) => all.indexOf(kind) === index);
    items.push({ label: "Letter order", value: order.join(" → ") });
  }

  const substitutes = spec.fonts.filter((font) => !font.exact).map((font) => `${font.source.replace(/[-,].*$/, "")} is shown with ${font.label}.`);
  return { items, notes: [...new Set([...substitutes, ...spec.warnings])] };
}
