import type { BlockSpec, StyleSpec } from "./analyze";
import type { Part } from "./tokens";

const KIND = "contact:linkedin";

const isDetail = (part: Part) => part.token === "email" || part.token === "phone";
const isContact = (part: Part) => isDetail(part) || part.token === "location";
const parts = (block: BlockSpec) => [...block.left, ...block.right];

/**
 * Gives a style that shows no LinkedIn a place for it, set like its email and phone. It joins
 * their line, or takes a line of its own where the style stacks contact details or puts them
 * in a right-hand column.
 */
export function withLinkedin(spec: StyleSpec): StyleSpec {
  const lines = spec.header.flatMap((kind) => (spec.blocks[kind] ? [{ kind, block: spec.blocks[kind] }] : []));
  if (lines.some(({ block }) => parts(block).some((part) => part.token === "linkedin"))) return spec;

  const contacts = lines.filter(({ block }) => parts(block).some(isContact));
  const target = [...contacts].reverse().find(({ block }) => parts(block).some(isDetail)) ?? contacts.at(-1);
  const inRight = Boolean(target && !target.block.left.some(isContact));
  const column = target ? (inRight ? target.block.right : target.block.left) : [];
  const like = column.find((part) => part.token === "email") ?? column.find(isDetail) ?? column.find(isContact);
  const style = like?.style ?? spec.body;
  const separator = column.find((part) => isContact(part) && part.sep)?.sep ?? "  |  ";
  const label = column.find((part) => part.token === "literal" && /(e-?mail|phone|mobile)\s*:/i.test(part.text));
  const added: Part[] = label
    ? [
        { token: "literal", text: "LinkedIn: ", sep: separator, style: label.style },
        { token: "linkedin", text: "", sep: "", style },
      ]
    : [{ token: "linkedin", text: "", sep: separator, style }];

  const stacked = inRight || (column.filter(isContact).length === 1 && contacts.length > 1);
  if (target && !stacked) {
    const block = { ...target.block, left: [...target.block.left, ...added] };
    return { ...spec, blocks: { ...spec.blocks, [target.kind]: block } };
  }

  const after = target?.kind ?? lines.at(-1)?.kind;
  if (!after) return spec;
  const base = spec.blocks[after];
  // Rules under the old last line move below the new one.
  const below = base.decos.filter((deco) => deco.top > 0 && !deco.endKind);
  const index = contacts.findIndex((line) => line.kind === after);
  const stackedGap = index > 0 ? spec.gaps[`${contacts[index - 1].kind}>${after}`] : undefined;
  const gaps = { ...spec.gaps };
  for (const [key, value] of Object.entries(spec.gaps)) {
    if (key.startsWith(`${after}>`)) gaps[`${KIND}>${key.slice(after.length + 1)}`] = value;
  }
  gaps[`${after}>${KIND}`] = stackedGap ?? base.leading ?? Math.round(style.size * 135) / 100;
  const header = [...spec.header];
  header.splice(header.indexOf(after) + 1, 0, KIND);

  return {
    ...spec,
    header,
    gaps,
    blocks: {
      ...spec.blocks,
      [after]: { ...base, decos: base.decos.filter((deco) => !below.includes(deco)) },
      [KIND]: {
        ...base,
        style,
        align: inRight ? "right" : base.align,
        indent: inRight ? 0 : base.indent,
        left: added,
        right: [],
        sample: null,
        decos: below,
      },
    },
  };
}
