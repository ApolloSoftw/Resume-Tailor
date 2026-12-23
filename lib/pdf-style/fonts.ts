import { readFileSync } from "node:fs";
import path from "node:path";

export type FontMatch = { family: string; label: string; exact: boolean };

type Catalog = Record<string, { label: string; names: string[]; substitutes?: string[] }>;

// Bundled under assets/fonts/web (SIL Open Font License).
const WEB_FONTS: Catalog = {
  lato: { label: "Lato", names: ["lato"] },
  merriweather: { label: "Merriweather", names: ["merriweather"] },
  "playfair-display": { label: "Playfair Display", names: ["playfairdisplay", "playfair"] },
  "noto-serif": { label: "Noto Serif", names: ["notoserif"] },
  "noto-sans": { label: "Noto Sans", names: ["notosans"] },
  lora: { label: "Lora", names: ["lora"] },
  roboto: { label: "Roboto", names: ["roboto"] },
  "open-sans": { label: "Open Sans", names: ["opensans"] },
  "source-sans-3": { label: "Source Sans", names: ["sourcesans3", "sourcesanspro", "sourcesans"] },
  "source-serif-4": { label: "Source Serif", names: ["sourceserif4", "sourceserifpro", "sourceserif"] },
  inter: { label: "Inter", names: ["inter"] },
  montserrat: { label: "Montserrat", names: ["montserrat"] },
  raleway: { label: "Raleway", names: ["raleway"] },
  "eb-garamond": { label: "EB Garamond", names: ["ebgaramond"], substitutes: ["garamond", "agaramond", "adobegaramond", "agaramondpro"] },
  "cormorant-garamond": { label: "Cormorant Garamond", names: ["cormorantgaramond", "cormorant"] },
  "libre-baskerville": { label: "Libre Baskerville", names: ["librebaskerville"], substitutes: ["baskerville", "baskervilleoldface", "bookantiqua", "palatino", "palatinolinotype"] },
  "pt-sans": { label: "PT Sans", names: ["ptsans"] },
  "pt-serif": { label: "PT Serif", names: ["ptserif"] },
  "ibm-plex-sans": { label: "IBM Plex Sans", names: ["ibmplexsans", "plexsans"] },
  "ibm-plex-serif": { label: "IBM Plex Serif", names: ["ibmplexserif", "plexserif"] },
  "dm-sans": { label: "DM Sans", names: ["dmsans"] },
  jost: { label: "Jost", names: ["jost"], substitutes: ["futura", "centurygothic"] },
  nunito: { label: "Nunito", names: ["nunito"] },
  poppins: { label: "Poppins", names: ["poppins"] },
  "work-sans": { label: "Work Sans", names: ["worksans"] },
  gelasio: { label: "Gelasio", names: ["gelasio"], substitutes: ["georgia"] },
  "fira-sans": { label: "Fira Sans", names: ["firasans"], substitutes: ["trebuchet", "trebuchetms"] },
};

const SYSTEM_DIR = "/usr/share/fonts/truetype";

const FILE_FONTS: Record<string, { label: string; names: string[]; substitutes?: string[]; files: Array<[string, number, string]> }> = {
  carlito: { label: "Carlito", names: ["carlito"], substitutes: ["calibri"], files: assetFiles("Carlito") },
  caladea: { label: "Caladea", names: ["caladea"], substitutes: ["cambria"], files: assetFiles("Caladea") },
  "liberation-sans": {
    label: "Liberation Sans",
    names: ["liberationsans", "arimo"],
    substitutes: ["arial", "helvetica", "helveticaneue", "arialnarrow"],
    files: liberationFiles("LiberationSans"),
  },
  "liberation-serif": {
    label: "Liberation Serif",
    names: ["liberationserif", "tinos"],
    substitutes: ["times", "timesnewroman", "timesroman"],
    files: liberationFiles("LiberationSerif"),
  },
  "liberation-mono": {
    label: "Liberation Mono",
    names: ["liberationmono", "cousine"],
    substitutes: ["courier", "couriernew", "consolas"],
    files: liberationFiles("LiberationMono"),
  },
  "dejavu-sans": {
    label: "DejaVu Sans",
    names: ["dejavusans"],
    substitutes: ["verdana", "tahoma"],
    files: [
      [path.join(SYSTEM_DIR, "dejavu", "DejaVuSans.ttf"), 400, "normal"],
      [path.join(SYSTEM_DIR, "dejavu", "DejaVuSans-Bold.ttf"), 700, "normal"],
    ],
  },
};

// Metric-compatible replacements look the same, so they are not reported as a font change.
const METRIC_COMPATIBLE = new Set(["calibri", "cambria", "arial", "helvetica", "times", "timesnewroman", "timesroman", "courier", "couriernew", "georgia"]);

function assetFiles(name: string): Array<[string, number, string]> {
  const root = path.join(process.cwd(), "assets", "fonts");
  return [
    [path.join(root, `${name}-Regular.ttf`), 400, "normal"],
    [path.join(root, `${name}-Bold.ttf`), 700, "normal"],
    [path.join(root, `${name}-Italic.ttf`), 400, "italic"],
  ];
}

function liberationFiles(name: string): Array<[string, number, string]> {
  const root = path.join(SYSTEM_DIR, "liberation");
  return [
    [path.join(root, `${name}-Regular.ttf`), 400, "normal"],
    [path.join(root, `${name}-Bold.ttf`), 700, "normal"],
    [path.join(root, `${name}-Italic.ttf`), 400, "italic"],
    [path.join(root, `${name}-BoldItalic.ttf`), 700, "italic"],
  ];
}

export function parseFontName(raw: string) {
  const name = raw.replace(/^[A-Z]{6}\+/, "");
  const separator = name.search(/[-,]/);
  // Variable fonts put their default instance in the family part, e.g. "MontserratThin-Bold",
  // so the weight comes from the suffix when there is one.
  const suffix = (separator > 0 ? name.slice(separator + 1) : name).toLowerCase();
  const base = (separator > 0 ? name.slice(0, separator) : name)
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .replace(/(psmt|mt|ps)$/, "")
    .replace(/\d+pt$/, "")
    .replace(/(thin|hairline|extralight|light|regular|medium|semibold|demibold|bold|extrabold|black|heavy|italic|oblique)+$/, "")
    .replace(/(extra|semi|demi)$/, "");
  let weight = 400;
  if (/thin|hairline/.test(suffix)) weight = 100;
  else if (/(extra|ultra)[-_ ]?light/.test(suffix)) weight = 200;
  else if (/light/.test(suffix)) weight = 300;
  else if (/(semi|demi)[-_ ]?bold|demi/.test(suffix)) weight = 600;
  else if (/(extra|ultra)[-_ ]?bold/.test(suffix)) weight = 800;
  else if (/black|heavy/.test(suffix)) weight = 900;
  else if (/bold/.test(suffix)) weight = 700;
  else if (/medium/.test(suffix)) weight = 500;
  const italic = /italic|oblique|-it$/.test(name.toLowerCase());
  return { name, base, weight, italic };
}

export function matchFont(base: string, original: string): FontMatch {
  for (const catalog of [WEB_FONTS, FILE_FONTS] as Catalog[]) {
    for (const [family, entry] of Object.entries(catalog)) {
      if (entry.names.includes(base)) return { family, label: entry.label, exact: true };
      if (entry.substitutes?.includes(base)) return { family, label: entry.label, exact: METRIC_COMPATIBLE.has(base) };
    }
  }
  const text = `${base} ${original}`.toLowerCase();
  if (/mono|courier|consol/.test(text)) return { family: "liberation-mono", label: "Liberation Mono", exact: false };
  const serif = /(?<!sans[-_ ]?)serif|roman|garamond|book|minion|antiqua|didot|bodoni|times|charter/.test(text) && !/sans/.test(text);
  return serif
    ? { family: "liberation-serif", label: "Liberation Serif", exact: false }
    : { family: "liberation-sans", label: "Liberation Sans", exact: false };
}

export function fontLabel(family: string) {
  return WEB_FONTS[family]?.label ?? FILE_FONTS[family]?.label ?? family;
}

export function cssFamily(family: string) {
  return `'rt-${family}'`;
}

const LATIN = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const LATIN_EXT = "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF";

const cache = new Map<string, string>();

export function fontFaceCss(families: Iterable<string>) {
  return [...new Set(families)].map((family) => familyCss(family)).join("\n");
}

function familyCss(family: string) {
  const cached = cache.get(family);
  if (cached !== undefined) return cached;
  const rules: string[] = [];
  const face = (file: string, weight: number, style: string, format: string, range?: string) => {
    let bytes: Buffer;
    try {
      bytes = readFileSync(file);
    } catch {
      return;
    }
    const type = format === "woff2" ? "font/woff2" : "font/ttf";
    rules.push(
      `@font-face { font-family: ${cssFamily(family)}; src: url(data:${type};base64,${bytes.toString("base64")}) format("${format}"); font-weight: ${weight}; font-style: ${style};${range ? ` unicode-range: ${range};` : ""} }`,
    );
  };
  if (WEB_FONTS[family]) {
    const root = path.join(process.cwd(), "assets", "fonts", "web", family);
    for (const [weight, style] of [[400, "normal"], [600, "normal"], [700, "normal"], [400, "italic"], [700, "italic"]] as const) {
      face(path.join(root, `latin-${weight}-${style}.woff2`), weight, style, "woff2", LATIN);
      face(path.join(root, `latin-ext-${weight}-${style}.woff2`), weight, style, "woff2", LATIN_EXT);
    }
  } else {
    for (const [file, weight, style] of FILE_FONTS[family]?.files ?? []) face(file, weight, style, "truetype");
  }
  const css = rules.join("\n");
  cache.set(family, css);
  return css;
}
