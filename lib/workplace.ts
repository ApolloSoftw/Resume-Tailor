import { isJobPlatformUrl } from "@/lib/employer/links";
import { safeFetch } from "@/lib/employer/network";

const BROAD_LOCATIONS = new Set([
  "anywhere",
  "canada",
  "global",
  "multiple locations",
  "north america",
  "remote",
  "u.s.",
  "united states",
  "us",
  "usa",
  "worldwide",
]);

export function explicitWorkplace(text: string) {
  const lower = text
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .toLowerCase();
  const hybrid =
    /#li-hybrid\b/.test(lower) ||
    /hybrid working arrangement/.test(lower) ||
    /working arrangement[\s:;/-]{0,12}hybrid/.test(lower) ||
    /\bhybrid (role|position|schedule)\b/.test(lower) ||
    /\b(role|position|job) is hybrid\b/.test(lower);
  const onsite =
    /#li-onsite\b|#li-on-site\b/.test(lower) ||
    /working arrangement[\s:;/-]{0,12}on-?site/.test(lower) ||
    /\bnot remote\b/.test(lower) ||
    /\bon-?site (role|position)\b/.test(lower);
  const remote =
    /#li-remote\b/.test(lower) ||
    /100%\s*remote/.test(lower) ||
    /\bfully remote\b/.test(lower) ||
    /remote work(?:ing)? arrangement/.test(lower) ||
    /\bremote opportunity\b/.test(lower) ||
    /\bwork from home\b/.test(lower) ||
    /\bwfh\b/.test(lower);

  if (hybrid) return "Hybrid";
  if (onsite && remote) return "Hybrid";
  if (onsite) return "On-site";
  if (remote) return "Fully remote";
  return "";
}

export function officeLocation(location: string) {
  const value = location.trim();
  if (!value || /\bremote\b/i.test(value)) return false;
  const lower = value.toLowerCase().replace(/\./g, "");
  if (BROAD_LOCATIONS.has(lower)) return false;
  return /,/.test(value) || /\b[A-Z]{2}\b/.test(value);
}

export function resolveWorkplace(structured: string, text: string, location = "") {
  const explicit = explicitWorkplace(text);
  if (explicit === "Hybrid" || explicit === "On-site") return explicit;
  if (structured === "Hybrid" || structured === "On-site") return structured;
  if (explicit === "Fully remote") return "Fully remote";
  if (structured === "Fully remote") {
    if (officeLocation(location)) return "On-site";
    return "Fully remote";
  }
  return structured || "Not specified";
}

function workdayCxsUrl(pageUrl: string) {
  try {
    const url = new URL(pageUrl);
    if (!url.hostname.endsWith("myworkdayjobs.com")) return "";
    const tenant = url.hostname.split(".")[0] ?? "";
    const parts = url.pathname.split("/").filter(Boolean);
    const job = parts.indexOf("job");
    if (!tenant || job < 1) return "";
    const site = parts[job - 1] ?? "";
    const rest = parts.slice(job).join("/");
    return `https://${url.hostname}/wday/cxs/${tenant}/${site}/${rest}`;
  } catch {
    return "";
  }
}

function companySlug(host: string) {
  const labels = host.replace(/^www\./, "").toLowerCase().split(".");
  const skip = new Set(["apply", "boards", "careers", "global", "job", "jobs", "www"]);
  const core = labels.filter((label) => !skip.has(label));
  if (core.length < 2) return "";
  return core[core.length - 2] ?? "";
}

function requisitionId(pageUrl: string) {
  try {
    return new URL(pageUrl).pathname.match(/\/job\/([A-Za-z]{1,6}\d{5,})\b/i)?.[1] ?? "";
  } catch {
    return "";
  }
}

function workdayDescription(body: string) {
  try {
    const data = JSON.parse(body) as { jobPostingInfo?: { jobDescription?: string } };
    return data.jobPostingInfo?.jobDescription ?? "";
  } catch {
    return "";
  }
}

function careerSite(finalUrl: string, body: string) {
  const fromUrl = finalUrl.match(/\/(?:[a-z]{2}-[A-Z]{2})\/([A-Za-z0-9_]+)(?:\/|$)/)?.[1] ?? "";
  if (fromUrl && !/^(wday|job|jobs)$/i.test(fromUrl)) return fromUrl;
  return body.match(/\/(?:[a-z]{2}-[A-Z]{2})\/([A-Za-z0-9_]{3,})\//)?.[1] ?? "";
}

async function workdaySearchText(pageUrl: string) {
  let host = "";
  try {
    host = new URL(pageUrl).hostname;
  } catch {
    return "";
  }
  if (host.endsWith("myworkdayjobs.com") || isJobPlatformUrl(pageUrl)) return "";
  const requisition = requisitionId(pageUrl);
  const slug = companySlug(host);
  if (!requisition || !slug) return "";

  const home = await safeFetch(`https://${slug}.wd3.myworkdayjobs.com/`, {
    accept: "text/html",
    timeoutMs: 8000,
  });
  const site = careerSite(home?.finalUrl || "", home?.body || "");
  if (!site) return "";

  const found = await safeFetch(`https://${slug}.wd3.myworkdayjobs.com/wday/cxs/${slug}/${site}/jobs`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ appliedFacets: {}, limit: 5, offset: 0, searchText: requisition }),
    accept: "application/json",
    timeoutMs: 8000,
  });
  if (!found?.ok) return "";
  let externalPath = "";
  try {
    const data = JSON.parse(found.body) as { jobPostings?: Array<{ externalPath?: string }> };
    externalPath = data.jobPostings?.[0]?.externalPath ?? "";
  } catch {
    return "";
  }
  if (!externalPath) return "";
  const detail = await safeFetch(`https://${slug}.wd3.myworkdayjobs.com/wday/cxs/${slug}/${site}${externalPath}`, {
    accept: "application/json",
    timeoutMs: 8000,
  });
  return detail?.ok ? workdayDescription(detail.body) : "";
}

export async function employerPostingText(rawUrl: string) {
  const cxs = workdayCxsUrl(rawUrl);
  if (cxs) {
    const detail = await safeFetch(cxs, { accept: "application/json", timeoutMs: 8000 });
    return detail?.ok ? workdayDescription(detail.body) : "";
  }
  const page = await safeFetch(rawUrl, { accept: "text/html,application/xhtml+xml", timeoutMs: 8000 });
  if (page?.ok && !page.blocked && page.body) return page.body;
  return workdaySearchText(rawUrl);
}
