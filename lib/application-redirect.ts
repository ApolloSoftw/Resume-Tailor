import { cleanEmployerUrl, isJobPlatformUrl } from "@/lib/employer/links";
import { isPublicHttpUrl } from "@/lib/employer/network";

const MAX_HOPS = 5;
const SKIP_HOSTS = [
  "linkedin.com",
  "twitter.com",
  "x.com",
  "facebook.com",
  "instagram.com",
  "youtube.com",
  "wikipedia.org",
  "github.com",
  "crunchbase.com",
  "google.com",
  "accounts.google.com",
];

const DESTINATION_KEYS = new Set([
  "url",
  "u",
  "r",
  "redirect",
  "redirect_url",
  "redirecturl",
  "dest",
  "destination",
  "target",
  "continue",
  "next",
  "goto",
  "link",
  "out",
  "return",
  "returnurl",
  "return_url",
  "applyurl",
  "apply_url",
  "externalurl",
  "external_url",
  "joburl",
  "job_url",
  "applicationurl",
  "application_url",
  "originalurl",
  "original_url",
  "companyurl",
  "company_url",
]);

export type RedirectLookup = {
  status: number;
  location: string | null;
};

type RedirectDeps = {
  lookup?: (url: string) => Promise<RedirectLookup | null>;
  isPublic?: (url: string) => Promise<boolean>;
};

function hostOf(value: string) {
  try {
    return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function skippedHost(url: string) {
  const host = hostOf(url);
  return SKIP_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

function destinationKey(key: string) {
  const name = key.toLowerCase().replace(/\[|\]/g, "");
  return DESTINATION_KEYS.has(name) || name.endsWith("url") || name.includes("redirect") || name.includes("destination");
}

function decodeNested(value: string) {
  let current = value.trim();
  for (let i = 0; i < 2; i += 1) {
    if (!/%[0-9a-f]{2}/i.test(current)) break;
    try {
      const next = decodeURIComponent(current);
      if (next === current) break;
      current = next;
    } catch {
      break;
    }
  }
  return current;
}

export function resolveRelativeUrl(value: string, base: string) {
  const trimmed = value.trim();
  if (!trimmed || /^javascript:/i.test(trimmed) || /^data:/i.test(trimmed)) return "";
  const candidate = trimmed.startsWith("//") ? `https:${trimmed}` : trimmed;
  try {
    const url = new URL(candidate, base);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    if (url.username || url.password) return "";
    return url.toString();
  } catch {
    return "";
  }
}

export function usableApplicationLink(raw: string) {
  const cleaned = cleanEmployerUrl(raw);
  if (!cleaned || isJobPlatformUrl(cleaned) || skippedHost(cleaned)) return "";
  try {
    const path = new URL(cleaned).pathname.replace(/\/+$/, "");
    if (!path) return "";
  } catch {
    return "";
  }
  return cleaned;
}

export function embeddedDestinationUrls(raw: string, depth = 0): string[] {
  if (depth > 3) return [];
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return [];
  }
  const named: string[] = [];
  const other: string[] = [];
  for (const [key, value] of url.searchParams) {
    const decoded = decodeNested(value);
    const absoluteLike = /^https?:\/\//i.test(decoded) || decoded.startsWith("//");
    const relativeLike = decoded.startsWith("/") || decoded.startsWith("./") || decoded.startsWith("../");
    if (!absoluteLike && !(relativeLike && destinationKey(key))) continue;
    const absolute = resolveRelativeUrl(decoded, raw);
    const usable = usableApplicationLink(absolute);
    const bucket = destinationKey(key) ? named : other;
    if (usable) bucket.push(usable);
    const next = usable || cleanEmployerUrl(absolute);
    if (next && next !== cleanEmployerUrl(raw)) {
      bucket.push(...embeddedDestinationUrls(next, depth + 1).filter((item) => usableApplicationLink(item)));
    }
  }
  return [...named, ...other];
}

export function companyDestinationFromUrl(raw: string) {
  return embeddedDestinationUrls(raw)[0] ?? "";
}

async function defaultLookup(url: string): Promise<RedirectLookup | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(url, {
      method: "GET",
      redirect: "manual",
      cache: "no-store",
      signal: controller.signal,
      headers: {
        Accept: "text/html,application/xhtml+xml",
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
      },
    });
    await response.body?.cancel();
    return { status: response.status, location: response.headers.get("location") };
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function companyApplicationLinkFromPlatform(start: string, deps?: RedirectDeps) {
  const lookup = deps?.lookup ?? defaultLookup;
  const isPublic = deps?.isPublic ?? isPublicHttpUrl;
  let current = cleanEmployerUrl(start) || start;
  const seen = new Set<string>();

  for (let hop = 0; hop <= MAX_HOPS; hop += 1) {
    if (seen.has(current)) return "";
    seen.add(current);

    const embedded = companyDestinationFromUrl(current);
    if (embedded) return (await isPublic(embedded)) ? embedded : "";
    if (!(await isPublic(current))) return "";

    const response = await lookup(current);
    if (!response || response.status < 300 || response.status >= 400 || !response.location) {
      const landed = usableApplicationLink(current);
      return landed && (await isPublic(landed)) ? landed : "";
    }

    const next = resolveRelativeUrl(response.location, current);
    if (!next || !(await isPublic(next))) return "";
    const cleaned = cleanEmployerUrl(next) || next;
    const fromNext = companyDestinationFromUrl(cleaned);
    if (fromNext) return (await isPublic(fromNext)) ? fromNext : "";
    const direct = usableApplicationLink(cleaned);
    if (direct) return direct;
    current = cleaned;
  }

  return "";
}
