import { companyApplicationLinkFromPlatform, companyDestinationFromUrl } from "@/lib/application-redirect";
import { companyFromDocument } from "@/lib/company-name";
import { extractEmployerUrl, type EmployerCandidate } from "@/lib/employer/extract";
import { cleanEmployerUrl, externalApplicationUrl, isJobPlatformUrl, originalJobPostUrl } from "@/lib/employer/links";
import { isPublicHttpUrl, safeFetch } from "@/lib/employer/network";
import { loadPlatformJob, platformJobFromSession, type PlatformJob } from "@/lib/job-platform";
import { resolveEngineerRole, type EngineerRole } from "@/lib/job-skill-match";
import { employerPostingText, explicitWorkplace, resolveWorkplace } from "@/lib/workplace";

export type JobCheckResult = {
  url: string;
  title: string;
  techStack: string[];
  techSkillId: string;
  engineerRole: EngineerRole | null;
  remote: string;
  securityClearance: string;
  source: "page" | "url";
  platform: string;
  company: string;
  role: string;
  originalUrl: string;
  platformUrl: string;
  postedDate: string | null;
  notice?: string;
  reviewRequired: boolean;
  reviewReason: string;
  employerCandidates: EmployerCandidate[];
};

export function normalizeJobUrl(raw: string) {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function stripHtml(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export function jobLabel(value: string | undefined) {
  let text = (value || "").replace(/\s+/g, " ").trim();
  text = text.replace(/\s+\|\s+LinkedIn$/i, "").trim();
  if (!text || text.length > 180) return "";
  if (/^\d{5,}$/.test(text)) return "";
  if (/^https?:\/\//i.test(text)) return "";
  if (/^(untitled job|linkedin|jobright|indeed|jobs?|search|apply|easy apply|save|promoted|careers?)$/i.test(text)) {
    return "";
  }
  return text;
}

function extractTitle(html: string, url: string) {
  const og = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i);
  if (og?.[1]) return og[1].trim();
  const title = html.match(/<title[^>]*>([^<]+)<\/title>/i);
  if (title?.[1]) return title[1].replace(/\s+/g, " ").trim();
  const path = new URL(url).pathname.split("/").filter(Boolean).pop() ?? "";
  const slug = decodeURIComponent(path).replace(/^\d+[-_]/, "");
  if (/^\d{5,}$/.test(slug)) return "";
  return titleCaseSlug(slug) || "";
}

function detectRemote(text: string) {
  return resolveWorkplace("", text);
}

function detectClearance(text: string) {
  const lower = text.toLowerCase();
  if (/ts\/?sci|top secret|secret clearance|security clearance required|must (have|hold) (a )?clearance/.test(lower)) {
    if (/ts\/?sci/.test(lower)) return "TS/SCI required";
    if (/top secret/.test(lower)) return "Top Secret required";
    return "Required";
  }
  if (/clearance (not|is not) required|no (security )?clearance|does not require.{0,20}clearance/.test(lower)) {
    return "Not required";
  }
  if (/security clearance|clearance/.test(lower)) return "Mentioned";
  return "Not required";
}

const PLATFORM_RULES: Array<[RegExp, string]> = [
  [/linkedin\.com$/, "LinkedIn"],
  [/jobright\.ai$/, "Jobright"],
  [/indeed\.com$/, "Indeed"],
  [/greenhouse\.io$/, "Greenhouse"],
  [/lever\.co$/, "Lever"],
  [/ashbyhq\.com$/, "Ashby"],
  [/myworkdayjobs\.com$/, "Workday"],
  [/smartrecruiters\.com$/, "SmartRecruiters"],
  [/glassdoor\.com$/, "Glassdoor"],
  [/ziprecruiter\.com$/, "ZipRecruiter"],
  [/dice\.com$/, "Dice"],
  [/wellfound\.com$|angel\.co$/, "Wellfound"],
  [/builtin\.com$/, "Built In"],
  [/remoteok\.com$/, "Remote OK"],
  [/weworkremotely\.com$/, "We Work Remotely"],
  [/jobvite\.com$/, "Jobvite"],
  [/icims\.com$/, "iCIMS"],
  [/bamboohr\.com$/, "BambooHR"],
  [/workable\.com$/, "Workable"],
  [/recruitee\.com$/, "Recruitee"],
];

export { isJobPlatformUrl };

export function sameJobPlatform(left: string, right: string) {
  const normalize = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");
  const a = normalize(left);
  const b = normalize(right);
  if (!a || !b) return false;
  if (a === b) return true;
  const shorter = a.length <= b.length ? a : b;
  const longer = a.length <= b.length ? b : a;
  return shorter.length >= 6 && longer.startsWith(shorter);
}

export function sameJobLink(left: string, right: string) {
  const normalize = (value: string) => normalizeJobUrl(value)?.replace(/\/$/, "") ?? "";
  const a = normalize(left);
  const b = normalize(right);
  return Boolean(a && b && a === b);
}

export function platformJobKey(url: string) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "");
    const parts = parsed.pathname.split("/").filter(Boolean).map((part) => decodeURIComponent(part));
    if (host.endsWith("jobright.ai")) {
      const info = parts.lastIndexOf("info");
      return info >= 0 ? parts[info + 1] ?? "" : "";
    }
    if (host.endsWith("linkedin.com")) {
      const current = parsed.searchParams.get("currentJobId");
      if (current && /^\d{5,}$/.test(current)) return current;
      const view = parts.lastIndexOf("view");
      const slug = view >= 0 ? parts[view + 1] : "";
      return slug.match(/(\d{5,})$/)?.[1] ?? "";
    }
    if (host.endsWith("indeed.com")) return parsed.searchParams.get("jk") ?? "";
    if (host.endsWith("ziprecruiter.com")) {
      return parsed.searchParams.get("jid") || parsed.pathname.match(/(\d{6,})/)?.[1] || "";
    }
    if (host.endsWith("glassdoor.com")) {
      return parsed.searchParams.get("jl") || parsed.pathname.match(/(\d{6,})/)?.[1] || "";
    }
    const last = parts.at(-1) ?? "";
    if (/^(jobs?|view|info|search)$/i.test(last)) return "";
    if (/^[a-f0-9]{12,}$/i.test(last) || /^\d{6,}$/.test(last)) return last;
    return "";
  } catch {
    return "";
  }
}

function jobResultFromPage(html: string) {
  const nextData = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/i)?.[1] ?? "";
  if (!nextData) return null;
  try {
    const data = JSON.parse(nextData) as {
      props?: { pageProps?: { dataSource?: { jobResult?: Record<string, unknown> } } };
    };
    return data.props?.pageProps?.dataSource?.jobResult ?? null;
  } catch {
    return null;
  }
}

function unescapeLink(value: string) {
  return value.replace(/\\u0026/g, "&").replace(/\\\//g, "/").replace(/&amp;/g, "&");
}

export function employerApplyLink(raw: string, pastedUrl: string) {
  const link = specificJobLink(cleanEmployerUrl(raw), pastedUrl);
  if (!link || isJobPlatformUrl(link)) return "";
  return cleanEmployerUrl(link);
}

export function applyLinkFromPage(html: string, pastedUrl: string) {
  const job = jobResultFromPage(html);
  const structured = [job?.applyLink, job?.originalUrl, job?.url].filter(
    (value): value is string => typeof value === "string",
  );
  for (const value of structured) {
    const link = employerApplyLink(value, pastedUrl);
    if (link) return link;
  }

  const patterns = [
    /"applyLink"\s*:\s*"([^"]+)"/i,
    /"originalUrl"\s*:\s*"([^"]+)"/i,
    /"companyApplyUrl"\s*:\s*"([^"]+)"/i,
    /"externalApplyUrl"\s*:\s*"([^"]+)"/i,
  ];
  for (const pattern of patterns) {
    const raw = html.match(pattern)?.[1];
    if (!raw) continue;
    const link = employerApplyLink(unescapeLink(raw), pastedUrl);
    if (link) return link;
  }
  return "";
}

export function platformFromUrl(url: string) {
  const host = new URL(url).hostname.replace(/^www\./, "");
  for (const [pattern, name] of PLATFORM_RULES) {
    if (pattern.test(host)) return name;
  }
  return host;
}

function titleCaseSlug(value: string) {
  return decodeURIComponent(value)
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function companyFromUrl(url: string) {
  const parsed = new URL(url);
  const host = parsed.hostname.replace(/^www\./, "");
  const parts = parsed.pathname.split("/").filter(Boolean);
  if ((host.endsWith("greenhouse.io") || host.endsWith("lever.co") || host.endsWith("ashbyhq.com")) && parts[0]) {
    if (!["jobs", "embed", "job"].includes(parts[0].toLowerCase())) return titleCaseSlug(parts[0]);
  }
  return "";
}

function readJobPosting(html: string) {
  const blocks = html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi);
  const postings: Record<string, unknown>[] = [];

  const collect = (node: unknown) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      node.forEach(collect);
      return;
    }
    const record = node as Record<string, unknown>;
    const type = record["@type"];
    const types = (Array.isArray(type) ? type : [type]).map((item) => String(item).toLowerCase());
    if (types.includes("jobposting")) postings.push(record);
    if (record["@graph"]) collect(record["@graph"]);
  };

  for (const block of blocks) {
    try {
      collect(JSON.parse(block[1].trim()));
    } catch {
      continue;
    }
  }

  return postings[0] ?? null;
}

function organizationName(posting: Record<string, unknown> | null) {
  const org = posting?.hiringOrganization;
  if (org && typeof org === "object" && "name" in org && typeof org.name === "string") {
    return org.name.trim();
  }
  return "";
}

function metaContent(html: string, attr: "property" | "name", key: string) {
  const pattern = new RegExp(
    `<meta[^>]+${attr}=["']${key}["'][^>]+content=["']([^"']+)["']`,
    "i",
  );
  const swapped = new RegExp(
    `<meta[^>]+content=["']([^"']+)["'][^>]+${attr}=["']${key}["']`,
    "i",
  );
  return html.match(pattern)?.[1]?.trim() || html.match(swapped)?.[1]?.trim() || "";
}

function canonicalUrl(html: string, fallback: string) {
  const href =
    html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']+)["']/i)?.[1] ||
    html.match(/<link[^>]+href=["']([^"']+)["'][^>]+rel=["']canonical["']/i)?.[1] ||
    metaContent(html, "property", "og:url");
  if (!href) return fallback;
  try {
    const url = new URL(href, fallback);
    if (url.protocol !== "http:" && url.protocol !== "https:") return fallback;
    return url.toString();
  } catch {
    return fallback;
  }
}

export function parsePostedDate(value: string | null | undefined) {
  if (!value) return null;
  const trimmed = value.trim();
  if (/\d{4}/.test(trimmed)) {
    const direct = new Date(trimmed);
    if (!Number.isNaN(direct.getTime())) return direct.toISOString();
  }

  const relative = trimmed.match(/(\d+)\s*(hour|day|week|month)s?\s*ago/i);
  if (!relative) return null;
  const amount = Number(relative[1]);
  const unit = relative[2].toLowerCase();
  const date = new Date();
  if (unit.startsWith("hour")) date.setHours(date.getHours() - amount);
  if (unit.startsWith("day")) date.setDate(date.getDate() - amount);
  if (unit.startsWith("week")) date.setDate(date.getDate() - amount * 7);
  if (unit.startsWith("month")) date.setMonth(date.getMonth() - amount);
  return date.toISOString();
}

function postedDateFromPage(html: string, text: string, posting: Record<string, unknown> | null) {
  const fromPosting = typeof posting?.datePosted === "string" ? parsePostedDate(posting.datePosted) : null;
  if (fromPosting) return fromPosting;

  const time = html.match(/<time[^>]+datetime=["']([^"']+)["']/i)?.[1];
  const fromTime = parsePostedDate(time);
  if (fromTime) return fromTime;

  const published = metaContent(html, "property", "article:published_time");
  const fromMeta = parsePostedDate(published);
  if (fromMeta) return fromMeta;

  const written = text.match(
    /posted(?:\s+on)?\s+([A-Za-z]+\s+\d{1,2},\s+\d{4}|\d{4}-\d{2}-\d{2}|\d+\s+(?:hours?|days?|weeks?|months?)\s+ago)/i,
  );
  return parsePostedDate(written?.[1]);
}

export function analyzeJobText(
  originalUrl: string,
  htmlOrText: string,
  source: "page" | "url",
  platformUrl = originalUrl,
): JobCheckResult {
  const posting = source === "page" ? readJobPosting(htmlOrText) : null;
  const text = source === "page" ? stripHtml(htmlOrText) : htmlOrText;
  const postingTitle = typeof posting?.title === "string" ? posting.title.trim() : "";
  const title =
    postingTitle ||
    (source === "page" ? extractTitle(htmlOrText, originalUrl) : extractTitle("", originalUrl));
  const company =
    organizationName(posting) ||
    (source === "page" ? metaContent(htmlOrText, "property", "og:site_name") : "") ||
    companyFromUrl(platformUrl) ||
    companyFromUrl(originalUrl);
  const resolvedPlatformUrl = source === "page" ? canonicalUrl(htmlOrText, platformUrl) : platformUrl;
  const haystack = `${originalUrl} ${title} ${text}`.replace(/[-_]/g, " ");

  return {
    url: originalUrl,
    title,
    techStack: [],
    techSkillId: "",
    engineerRole: null,
    remote: detectRemote(haystack),
    securityClearance: detectClearance(haystack),
    source,
    platform: platformFromUrl(resolvedPlatformUrl),
    company,
    role: title,
    originalUrl,
    platformUrl: resolvedPlatformUrl,
    postedDate: source === "page" ? postedDateFromPage(htmlOrText, text, posting) : null,
    reviewRequired: false,
    reviewReason: "",
    employerCandidates: [],
  };
}

function specificJobLink(raw: string, pastedUrl: string) {
  const normalized = normalizeJobUrl(raw);
  if (!normalized || normalized === pastedUrl) return "";
  try {
    const path = new URL(normalized).pathname.replace(/\/$/, "");
    if (!path) return "";
  } catch {
    return "";
  }
  return normalized;
}

async function fetchJobPage(url: string) {
  const response = await safeFetch(url, { accept: "text/html,application/xhtml+xml", timeoutMs: 12000 });
  if (!response?.ok) return "";
  const errorPage = /[?&]error=|\/error\b|job not found|page not found/i.test(
    `${response.finalUrl} ${response.body.slice(0, 4000)}`,
  );
  if (response.body.length < 40 || errorPage) return "";
  return response.body;
}

export type PageJobFacts = {
  company?: string;
  role?: string;
};

export type SignedInJob = {
  source: "linkedin" | "jobright";
  payload: unknown;
};

function hostName(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

async function platformForCheck(url: string, signedIn: SignedInJob | null): Promise<PlatformJob | null> {
  const host = hostName(url);
  const expected = host.endsWith("linkedin.com") ? "linkedin" : host.endsWith("jobright.ai") ? "jobright" : "";
  const signed = signedIn && signedIn.source === expected ? platformJobFromSession(signedIn.source, signedIn.payload) : null;
  if (signed && (signed.title || signed.text)) {
    if (signed.applyLinks.length || expected !== "jobright") return signed;
    try {
      const visitor = await loadPlatformJob(url);
      if (!visitor?.applyLinks.length) return signed;
      return { ...signed, applyLinks: visitor.applyLinks, companyWebsite: signed.companyWebsite || visitor.companyWebsite };
    } catch {
      return signed;
    }
  }
  return expected || isJobPlatformUrl(url) ? loadPlatformJob(url) : null;
}

export async function checkJobUrl(
  url: string,
  originalJobPost = "",
  pageFacts: PageJobFacts = {},
  signedIn: SignedInJob | null = null,
): Promise<JobCheckResult> {
  const platformPaste = isJobPlatformUrl(url);
  const host = hostName(url);
  const signedPlatform = host.endsWith("linkedin.com") ? "linkedin" : host.endsWith("jobright.ai") ? "jobright" : "";
  const parsedSigned =
    signedIn && signedIn.source === signedPlatform ? platformJobFromSession(signedIn.source, signedIn.payload) : null;
  const usedSignedJob = Boolean(parsedSigned && (parsedSigned.title || parsedSigned.text));
  const platform = platformPaste ? await platformForCheck(url, signedIn) : null;
  const direct =
    externalApplicationUrl(originalJobPost) ||
    (platform?.applyLinks ?? []).map((link) => externalApplicationUrl(link)).find((link) => link) ||
    "";
  const hinted = direct || originalJobPostUrl(originalJobPost) || companyDestinationFromUrl(originalJobPost);
  const published = hinted && (await isPublicHttpUrl(hinted)) ? hinted : "";
  const html = platform?.html || (platform ? "" : await fetchJobPage(url));

  const base = html
    ? analyzeJobText(url, html, "page", url)
    : platform?.text
      ? analyzeJobText(url, platform.text, "url", url)
      : analyzeJobText(url, url, "url", url);
  const description = platform?.text || (html ? stripHtml(html).slice(0, 4000) : "");
  let title = jobLabel(pageFacts.role) || jobLabel(platform?.title) || jobLabel(base.title);
  let company = jobLabel(pageFacts.company) || jobLabel(platform?.company) || jobLabel(base.company);
  const redirected =
    platformPaste && !published && !(usedSignedJob && (platform?.applyLinks.length ?? 0) > 0)
      ? await companyApplicationLinkFromPlatform(url)
      : "";
  const extraction = platformPaste && !published
    ? await extractEmployerUrl({
        pastedUrl: url,
        html: platform?.html || html,
        links: [...(platform?.applyLinks ?? []), redirected].filter(Boolean),
        title,
        company,
        location: platform?.location || "",
        description,
        companyWebsite: platform?.companyWebsite || "",
        blocked: Boolean(platform?.blocked),
      })
    : null;
  const originalUrl = published || (extraction ? extraction.url : cleanEmployerUrl(url) || url);
  let remote = resolveWorkplace(platform?.remote || "", description, platform?.location || "");
  const needsWorkplace = remote === "Fully remote" || remote === "Not specified";
  if ((needsWorkplace || !title || !company) && originalUrl && !isJobPlatformUrl(originalUrl)) {
    const postingBody = await employerPostingText(originalUrl);
    if (needsWorkplace) {
      const workplace = explicitWorkplace(postingBody);
      if (workplace) remote = workplace;
    }
    if (postingBody && (!title || !company)) {
      const record = readJobPosting(postingBody);
      if (!title) {
        const postingTitle = typeof record?.title === "string" ? record.title : "";
        title = jobLabel(postingTitle) || jobLabel(extractTitle(postingBody, originalUrl));
      }
      if (!company) company = companyFromDocument(postingBody) || jobLabel(companyFromUrl(originalUrl));
    }
  }
  if (!title) title = "Untitled job";
  const engineerRole = resolveEngineerRole(title, description);
  const seeded: JobCheckResult = platformPaste
    ? {
        ...base,
        title,
        role: title,
        company,
        engineerRole,
        remote,
        securityClearance: platform?.clearance || base.securityClearance,
        postedDate: parsePostedDate(platform?.posted) || base.postedDate,
        platform: platformFromUrl(url),
        platformUrl: platformJobKey(url),
        originalUrl,
        reviewRequired: published ? false : (extraction?.reviewRequired ?? false),
        reviewReason: published ? "" : (extraction?.reviewReason ?? ""),
        employerCandidates: published ? [] : (extraction?.candidates ?? []),
      }
    : {
        ...base,
        title: title || base.title || "Untitled job",
        role: title || base.role || "Untitled job",
        company: company || base.company,
        originalUrl,
        platformUrl: "",
        engineerRole,
        remote,
      };

  const publicPage = !usedSignedJob && (host.endsWith("linkedin.com") || (host.endsWith("jobright.ai") && !platform?.text));
  if (publicPage) {
    seeded.notice =
      "The public job page was used. Sign in to LinkedIn or Jobright in this browser and check again to load the full job.";
  }

  return seeded;
}
