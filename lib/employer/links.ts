const PLATFORM_HOSTS = [
  "linkedin.com",
  "jobright.ai",
  "indeed.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "dice.com",
  "monster.com",
  "simplyhired.com",
  "wellfound.com",
  "angel.co",
  "builtin.com",
  "remoteok.com",
  "weworkremotely.com",
];

const SOCIAL_HOSTS = [
  "linkedin.com",
  "twitter.com",
  "x.com",
  "facebook.com",
  "instagram.com",
  "youtube.com",
  "wikipedia.org",
  "github.com",
  "crunchbase.com",
];

const TRACKING_PARAMS = new Set([
  "fbclid",
  "gclid",
  "gclsrc",
  "dclid",
  "msclkid",
  "mc_cid",
  "mc_eid",
  "_hsenc",
  "_hsmi",
  "_ga",
  "_gl",
  "yclid",
  "igshid",
  "gad_source",
  "gad_campaignid",
  "twclid",
  "li_fat_id",
  "jr_id",
  "oly_enc_id",
  "vero_id",
  "mkt_tok",
  "trk",
  "trkinfo",
  "tracking",
  "trackingid",
  "ref",
  "referrer",
  "gh_src",
  "lever-origin",
  "lever-source",
]);

const GENERIC_SEGMENTS = new Set([
  "about",
  "application",
  "apply",
  "blog",
  "career",
  "careers",
  "company",
  "companies",
  "contact",
  "en",
  "home",
  "index",
  "job",
  "jobs",
  "login",
  "news",
  "opening",
  "openings",
  "position",
  "positions",
  "privacy",
  "remote",
  "search",
  "sign-in",
  "signin",
  "terms",
  "us",
  "www",
]);

const JOB_HINTS = new Set([
  "apply",
  "application",
  "career",
  "careers",
  "job",
  "jobs",
  "o",
  "opening",
  "openings",
  "position",
  "positions",
]);

export type AtsProvider = "greenhouse" | "lever" | "ashby" | "smartrecruiters";

export type AtsBoard = {
  provider: AtsProvider;
  boardId: string;
  apiBase: string;
};

function hostnameOf(value: string) {
  try {
    return new URL(value).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}

function hostMatches(host: string, suffixes: string[]) {
  return suffixes.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
}

const CAREERS_INDEX = /^(job-openings|openings|careers|jobs|search|opportunities|all-jobs)$/i;

export function externalApplicationUrl(raw: string) {
  const cleaned = cleanEmployerUrl(raw);
  if (!cleaned || isJobPlatformUrl(cleaned)) return "";
  let url: URL;
  try {
    url = new URL(cleaned);
  } catch {
    return "";
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (!host.includes(".") || hostMatches(host, SOCIAL_HOSTS)) return "";
  return cleaned;
}

export function originalJobPostUrl(raw: string) {
  const cleaned = cleanEmployerUrl(raw);
  if (!cleaned || isJobPlatformUrl(cleaned)) return "";
  let url: URL;
  try {
    url = new URL(cleaned);
  } catch {
    return "";
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (!host.includes(".") || hostMatches(host, SOCIAL_HOSTS)) return "";
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length === 0 || CAREERS_INDEX.test(parts[parts.length - 1] ?? "")) return "";
  if (isEmployerJobUrl(cleaned, true)) return cleaned;
  const specific = parts.filter((part) => !GENERIC_SEGMENTS.has(part.toLowerCase()));
  if (specific.some((part) => part.length >= 8)) return cleaned;
  return "";
}

export function isJobPlatformUrl(url: string) {
  const host = hostnameOf(url);
  return Boolean(host) && hostMatches(host, PLATFORM_HOSTS);
}

export function isTrackingParam(key: string) {
  const name = key.toLowerCase();
  return name.startsWith("utm_") || name.startsWith("hsa_") || TRACKING_PARAMS.has(name);
}

export function cleanEmployerUrl(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return "";
  let url: URL;
  try {
    url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
  } catch {
    return "";
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return "";
  if (url.username || url.password) return "";
  url.hash = "";
  const kept = new URLSearchParams();
  for (const [key, value] of url.searchParams) {
    if (!isTrackingParam(key) && value) kept.append(key, value);
  }
  kept.sort();
  url.search = kept.toString();
  if (url.pathname.length > 1) url.pathname = url.pathname.replace(/\/+$/, "");
  return url.toString();
}

export function boardFromUrl(raw: string): AtsBoard | null {
  const cleaned = cleanEmployerUrl(raw);
  if (!cleaned) return null;
  let url: URL;
  try {
    url = new URL(cleaned);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  if (host === "careers.smartrecruiters.com" || host === "jobs.smartrecruiters.com") {
    const company = parts[0] ?? "";
    if (!/^[A-Za-z0-9][A-Za-z0-9_-]{0,80}$/.test(company) || /^\d+$/.test(company)) return null;
    return { provider: "smartrecruiters", boardId: company, apiBase: "https://api.smartrecruiters.com" };
  }
  const boardId = parts[0]?.toLowerCase() ?? "";
  if (!/^[a-z0-9][a-z0-9_-]{0,80}$/.test(boardId)) return null;

  if (host === "boards.greenhouse.io" || host === "job-boards.greenhouse.io" || host.endsWith(".greenhouse.io")) {
    if (boardId === "embed" || boardId === "jobs") return null;
    const apiBase = host.includes(".eu.")
      ? "https://boards-api.eu.greenhouse.io"
      : "https://boards-api.greenhouse.io";
    return { provider: "greenhouse", boardId, apiBase };
  }
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    const apiBase = host.includes(".eu.") ? "https://api.eu.lever.co" : "https://api.lever.co";
    return { provider: "lever", boardId, apiBase };
  }
  if (host === "jobs.ashbyhq.com") {
    return { provider: "ashby", boardId, apiBase: "https://api.ashbyhq.com" };
  }
  return null;
}

function hasJobId(url: URL) {
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.some((part) => /^[0-9a-f]{8}-[0-9a-f-]{8,}$/i.test(part) || /^\d{5,}$/.test(part) || /^[a-f0-9]{12,}$/i.test(part))) {
    return true;
  }
  for (const key of ["gh_jid", "ashby_jid", "jobid", "requisitionid", "gh_jid"]) {
    const value = url.searchParams.get(key) ?? url.searchParams.get(key.toUpperCase());
    if (value && value.length >= 3) return true;
  }
  return [...url.searchParams.keys()].some((key) => key.toLowerCase() === "gh_jid" && (url.searchParams.get(key)?.length ?? 0) >= 3);
}

function atsJobUrl(url: URL) {
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  const parts = url.pathname.split("/").filter(Boolean);
  if (host.endsWith("greenhouse.io")) return /\/jobs\/\d+/.test(url.pathname) || hasJobId(url);
  if (host === "jobs.lever.co" || host === "jobs.eu.lever.co") {
    return parts.length >= 2 && !GENERIC_SEGMENTS.has(parts[1].toLowerCase());
  }
  if (host === "jobs.ashbyhq.com") return parts.length >= 2;
  if (host.endsWith("myworkdayjobs.com")) return hasJobId(url) || parts.some((part) => /_/.test(part) && part.length > 8);
  if (host.endsWith("smartrecruiters.com")) return parts.length >= 2 && /^\d{6,}/.test(parts[1] ?? "");
  if (host.endsWith("recruitee.com")) return parts[0] === "o" && parts.length >= 2;
  if (host.endsWith("rippling.com")) return url.pathname.includes("/jobs/") && hasJobId(url);
  if (host.endsWith("icims.com")) return /\/jobs\/\d+/.test(url.pathname);
  if (host.endsWith("jobvite.com")) return /\/job\/[^/]+/i.test(url.pathname);
  if (host.endsWith("workable.com")) return parts.includes("j") || parts.length >= 3;
  if (host.endsWith("bamboohr.com")) return url.pathname.includes("/jobs/") || url.pathname.includes("/careers/");
  if (host.endsWith("oraclecloud.com")) return url.pathname.includes("/job/") || hasJobId(url);
  return false;
}

export function isEmployerJobUrl(raw: string, applyIntent = false) {
  const cleaned = cleanEmployerUrl(raw);
  if (!cleaned || isJobPlatformUrl(cleaned)) return false;
  let url: URL;
  try {
    url = new URL(cleaned);
  } catch {
    return false;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (!host || hostMatches(host, SOCIAL_HOSTS)) return false;
  if (atsJobUrl(url)) return true;
  if (!applyIntent) return false;

  const parts = url.pathname.split("/").filter(Boolean).map((part) => part.toLowerCase());
  if (!parts.some((part) => JOB_HINTS.has(part)) && !hasJobId(url)) return false;
  const specific = parts.filter((part) => !GENERIC_SEGMENTS.has(part));
  if (hasJobId(url)) return true;
  return specific.some((part) => part.split("-").length >= 3 && part.length >= 12);
}

export function isCompanySite(raw: string) {
  const cleaned = cleanEmployerUrl(raw);
  if (!cleaned || isJobPlatformUrl(cleaned) || boardFromUrl(cleaned)) return false;
  let url: URL;
  try {
    url = new URL(cleaned);
  } catch {
    return false;
  }
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (!host || hostMatches(host, SOCIAL_HOSTS)) return false;
  if (atsJobUrl(url) || host.endsWith("greenhouse.io") || host.endsWith("lever.co") || host.endsWith("ashbyhq.com")) {
    return false;
  }
  return true;
}

export function canonicalJobKey(raw: string) {
  const cleaned = cleanEmployerUrl(raw);
  if (!cleaned) return "";
  const url = new URL(cleaned);
  const path = url.pathname.replace(/\/+$/, "").replace(/\/(?:apply|application)$/i, "").toLowerCase();
  const params = [...url.searchParams.entries()]
    .filter(([key]) => !isTrackingParam(key))
    .sort(([left], [right]) => left.localeCompare(right));
  return `${url.hostname.replace(/^www\./, "").toLowerCase()}${path}?${params.map(([key, value]) => `${key}=${value}`).join("&")}`;
}

function preferApplication(urls: string[]) {
  return (
    urls.find((url) => {
      try {
        return /\/(?:apply|application)$/i.test(new URL(url).pathname.replace(/\/+$/, ""));
      } catch {
        return false;
      }
    }) ?? urls[0]
  );
}

export function uniqueEmployerJobs(links: Array<{ url: string; applyIntent?: boolean }>) {
  const groups = new Map<string, string[]>();
  for (const link of links) {
    const cleaned = cleanEmployerUrl(link.url);
    if (!cleaned || !isEmployerJobUrl(cleaned, Boolean(link.applyIntent))) continue;
    const key = canonicalJobKey(cleaned);
    const group = groups.get(key) ?? [];
    group.push(cleaned);
    groups.set(key, group);
  }
  const options = [...groups.values()].map((group) => preferApplication(group));
  return {
    selected: options.length === 1 ? options[0] : "",
    options,
  };
}
