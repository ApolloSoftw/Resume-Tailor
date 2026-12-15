import { load } from "cheerio";
import { boardFromUrl, cleanEmployerUrl, isCompanySite, isEmployerJobUrl, isJobPlatformUrl } from "@/lib/employer/links";

export type FoundLink = {
  url: string;
  applyIntent: boolean;
};

const ATS_URL =
  /https?:\/\/(?:[\w.-]+\.)?(?:greenhouse\.io|lever\.co|ashbyhq\.com|myworkdayjobs\.com|smartrecruiters\.com|recruitee\.com|rippling\.com|icims\.com|jobvite\.com|workable\.com|bamboohr\.com|oraclecloud\.com)\/[^\s"'<>\\]+/gi;

function decodeLink(value: string) {
  return value
    .replace(/\\u0026/g, "&")
    .replace(/\\\//g, "/")
    .replace(/&amp;/g, "&")
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    .trim();
}

function absolute(value: string, pageUrl: string) {
  const decoded = decodeLink(value).replace(/[),.;]+$/, "");
  if (!decoded || decoded.startsWith("mailto:") || decoded.startsWith("javascript:")) return "";
  try {
    const url = new URL(decoded, pageUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.toString();
  } catch {
    return "";
  }
}

function pushLink(links: FoundLink[], seen: Set<string>, raw: string, pageUrl: string, applyIntent: boolean) {
  const url = absolute(raw, pageUrl);
  const cleaned = cleanEmployerUrl(url);
  if (!cleaned || seen.has(`${applyIntent}:${cleaned}`)) return;
  seen.add(`${applyIntent}:${cleaned}`);
  links.push({ url: cleaned, applyIntent });
}

function walkJsonLd(node: unknown, visit: (record: Record<string, unknown>) => void) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) {
    node.forEach((item) => walkJsonLd(item, visit));
    return;
  }
  const record = node as Record<string, unknown>;
  visit(record);
  if (record["@graph"]) walkJsonLd(record["@graph"], visit);
}

export function companySiteFromHtml(html: string, pageUrl: string) {
  const $ = load(html);
  let site = "";
  $("script[type='application/ld+json']").each((_, element) => {
    if (site) return;
    try {
      walkJsonLd(JSON.parse($(element).text()), (record) => {
        const type = record["@type"];
        const types = (Array.isArray(type) ? type : [type]).map((item) => String(item).toLowerCase());
        if (!types.includes("jobposting")) return;
        const org = record.hiringOrganization;
        if (org && typeof org === "object" && "url" in org && typeof org.url === "string") {
          const candidate = absolute(org.url, pageUrl);
          if (candidate && isCompanySite(candidate)) site = candidate;
        }
      });
    } catch {
      return;
    }
  });
  return site;
}

export function linksFromHtml(html: string, pageUrl: string, extra: string[] = []) {
  const links: FoundLink[] = [];
  const seen = new Set<string>();
  for (const link of extra) pushLink(links, seen, link, pageUrl, true);

  const $ = load(html);
  $("a[href], area[href], form[action]").each((_, element) => {
    const href = $(element).attr("href") || $(element).attr("action") || "";
    const label = [
      $(element).text(),
      $(element).attr("aria-label"),
      $(element).attr("title"),
      $(element).attr("class"),
      $(element).attr("id"),
    ]
      .filter(Boolean)
      .join(" ");
    pushLink(links, seen, href, pageUrl, /\bapply\b/i.test(label));
  });

  $("*").each((_, element) => {
    const attribs = ("attribs" in element ? element.attribs : {}) as Record<string, string>;
    for (const [key, value] of Object.entries(attribs)) {
      if (!/^data-/i.test(key) || !/https?:/i.test(value)) continue;
      const label = `${key} ${attribs.class ?? ""} ${attribs.id ?? ""}`;
      pushLink(links, seen, value, pageUrl, /apply/i.test(label));
    }
  });

  for (const match of html.matchAll(ATS_URL)) {
    pushLink(links, seen, match[0], pageUrl, false);
  }

  $("script[type='application/ld+json']").each((_, element) => {
    try {
      walkJsonLd(JSON.parse($(element).text()), (record) => {
        const type = record["@type"];
        const types = (Array.isArray(type) ? type : [type]).map((item) => String(item).toLowerCase());
        if (!types.includes("jobposting")) return;
        if (typeof record.url === "string") pushLink(links, seen, record.url, pageUrl, true);
        if (typeof record.sameAs === "string") pushLink(links, seen, record.sameAs, pageUrl, true);
      });
    } catch {
      return;
    }
  });

  const embedded = [
    /"applyLink"\s*:\s*"([^"]+)"/i,
    /"originalUrl"\s*:\s*"([^"]+)"/i,
    /"companyApplyUrl"\s*:\s*"([^"]+)"/i,
    /"externalApplyUrl"\s*:\s*"([^"]+)"/i,
  ];
  for (const pattern of embedded) {
    const raw = html.match(pattern)?.[1];
    if (raw) pushLink(links, seen, raw, pageUrl, true);
  }

  const refresh = html.match(/http-equiv=["']refresh["'][^>]+content=["'][^"']*url=([^"';]+)/i)?.[1];
  if (refresh) pushLink(links, seen, refresh, pageUrl, true);
  return links.filter((link) => {
    if (isJobPlatformUrl(link.url)) return true;
    return isEmployerJobUrl(link.url, link.applyIntent) || Boolean(boardFromUrl(link.url));
  });
}

export function careersLink(html: string, pageUrl: string) {
  const $ = load(html);
  let found = "";
  $("a[href]").each((_, element) => {
    if (found) return;
    const href = absolute($(element).attr("href") ?? "", pageUrl);
    if (!href) return;
    try {
      const url = new URL(href);
      const page = new URL(pageUrl);
      const host = url.hostname.replace(/^www\./, "");
      const pageHost = page.hostname.replace(/^www\./, "");
      const same = host === pageHost || host.endsWith(`.${pageHost}`) || pageHost.endsWith(`.${host}`);
      const path = url.pathname.toLowerCase();
      const label = $(element).text().toLowerCase();
      if (same && (path === "/careers" || path === "/jobs" || label.trim() === "careers" || label.trim() === "jobs")) {
        found = href;
      }
    } catch {
      return;
    }
  });
  return found;
}
