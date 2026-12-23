import type { StyleKind, StyleSpec } from "./analyze";

/** Bump when the analyzer changes what it extracts, so saved configurations are read from the PDF again. */
export const STYLE_CONFIG_VERSION = 1;

/** The JSON saved with a style: every formatting rule needed to render it without the sample PDF. */
export type StyleConfig = StyleSpec & { version: number };

export function toStyleConfig(spec: StyleSpec): StyleConfig {
  return { version: STYLE_CONFIG_VERSION, ...spec };
}

export function readStyleConfig(value: unknown, kind: StyleKind): StyleSpec | null {
  if (!value || typeof value !== "object") return null;
  const config = value as Partial<StyleConfig>;
  if (config.version !== STYLE_CONFIG_VERSION || config.kind !== kind) return null;
  return config.page && config.blocks ? (config as StyleSpec) : null;
}
