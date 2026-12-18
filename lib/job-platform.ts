import { safeFetch } from "@/lib/employer/network";

export type PlatformJob = {
  applyLinks: string[];
  title: string;
  company: string;
  text: string;
  remote: string;
  clearance: string;
  posted: string;
  location: string;
  companyWebsite: string;
  html: string;
  blocked: boolean;
};

const BROWSER_HEADERS = {
  Accept: "application/json, text/plain, */*",
  "User-Agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
  Origin: "https://jobright.ai",
  Referer: "https://jobright.ai/",
  "x-client-type": "web",
};

function hostOf(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function jobrightId(url: string) {
  const parts = new URL(url).pathname.split("/").filter(Boolean);
  const info = parts.lastIndexOf("info");
  return info >= 0 ? parts[info + 1] ?? "" : "";
}

function linkedinId(url: string) {
  const parsed = new URL(url);
  const current = parsed.searchParams.get("currentJobId");
  if (current && /^\d{5,}$/.test(current)) return current;
  const parts = parsed.pathname.split("/").filter(Boolean);
  const view = parts.lastIndexOf("view");
  const slug = view >= 0 ? parts[view + 1] ?? "" : "";
  return slug.match(/(\d{5,})$/)?.[1] ?? "";
}

function blankPlatform(partial: Partial<PlatformJob> = {}): PlatformJob {
  return {
    applyLinks: [],
    title: "",
    company: "",
    text: "",
    remote: "",
    clearance: "",
    posted: "",
    location: "",
    companyWebsite: "",
    html: "",
    blocked: false,
    ...partial,
  };
}

async function readJson(url: string, init?: { method?: "GET" | "POST"; headers?: Record<string, string>; body?: string }) {
  const response = await safeFetch(url, {
    method: init?.method,
    headers: init?.headers,
    body: init?.body,
    accept: "application/json",
    timeoutMs: 10000,
  });
  if (!response?.ok) return null;
  try {
    return JSON.parse(response.body) as unknown;
  } catch {
    return null;
  }
}

async function readText(url: string) {
  const response = await safeFetch(url, {
    accept: "text/html,application/xhtml+xml",
    headers: { "User-Agent": BROWSER_HEADERS["User-Agent"] },
    timeoutMs: 10000,
  });
  if (!response) return { html: "", blocked: true };
  if (response.blocked || !response.ok) return { html: "", blocked: response.blocked };
  return { html: response.body, blocked: false };
}

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function textOf(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function stringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map(textOf).filter(Boolean);
}

function skillNames(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item.trim();
      const record = asRecord(item);
      return textOf(record?.skill) || textOf(record?.displayName) || textOf(record?.featureName);
    })
    .filter(Boolean);
}

function httpLinks(...values: unknown[]) {
  const links: string[] = [];
  for (const value of values) {
    const text = textOf(value).replace(/\\u0026/g, "&").replace(/\\\//g, "/");
    if (/^https?:\/\//i.test(text)) links.push(text);
  }
  return links;
}

function jobRecordText(job: Record<string, unknown> | null) {
  if (!job) return "";
  const qualifications = asRecord(job.qualifications);
  return [
    textOf(job.jobTitle),
    textOf(job.jobNlpTitle),
    textOf(job.jobSummary),
    textOf(job.jdResponsibilitySummary),
    ...stringList(job.coreResponsibilities),
    ...stringList(job.skillSummaries),
    ...stringList(job.benefitsSummaries),
    ...stringList(qualifications?.mustHave),
    ...stringList(qualifications?.preferredHave),
    ...skillNames(job.jdCoreSkills),
    ...skillNames(job.skillMatchingScores),
  ]
    .filter(Boolean)
    .join("\n");
}

function workplaceModel(value: string) {
  const model = value.toLowerCase().replace(/[\s_]+/g, "-");
  if (model === "remote") return "remote";
  if (model === "hybrid") return "hybrid";
  if (model === "onsite" || model === "on-site") return "onsite";
  return "";
}

function remoteFromJob(job: Record<string, unknown> | null) {
  const listed = new Set<string>();
  const top = workplaceModel(textOf(job?.workModel));
  const locations = job?.jobLocationWorkModels;
  if (Array.isArray(locations)) {
    for (const item of locations) {
      const models = asRecord(item)?.workModel;
      if (!Array.isArray(models)) continue;
      for (const entry of models) {
        const model = workplaceModel(textOf(entry));
        if (model) listed.add(model);
      }
    }
  }
  if (top === "hybrid" || listed.has("hybrid")) return "Hybrid";
  if (top === "onsite") return "On-site";
  if (top === "remote") return "Fully remote";
  if (listed.has("remote") && listed.has("onsite")) return "Hybrid";
  if (listed.has("onsite")) return "On-site";
  if (listed.has("remote") || job?.isRemote === true) return "Fully remote";
  return "";
}

function clearanceFromJob(job: Record<string, unknown> | null) {
  if (job?.isClearanceRequired === true) return "Required";
  return "";
}

function jobrightFromShare(payload: unknown): PlatformJob | null {
  const root = asRecord(payload);
  const result = asRecord(root?.result) || root;
  const detail = asRecord(result?.jobDetail) || result;
  const company = asRecord(detail?.companyResult);
  const job = asRecord(detail?.jobResult) || asRecord(result?.jobResult);
  if (!job) return null;
  const title = textOf(job.jobTitle);
  const text = jobRecordText(job);
  if (!title && !text) return null;
  return blankPlatform({
    applyLinks: employerLinksFromJob(job),
    title,
    company: textOf(company?.companyName) || cleanCompanyName(textOf(job.companyName)),
    companyWebsite: textOf(company?.companyURL),
    location: textOf(job.jobLocation),
    text,
    remote: remoteFromJob(job),
    clearance: clearanceFromJob(job),
    posted: textOf(job.publishTime),
  });
}

async function jobrightSimilar(id: string) {
  const payload = asRecord(
    await readJson("https://swan-api.jobright.ai/swan/recommend/similar/jobs", {
      method: "POST",
      headers: { ...BROWSER_HEADERS, "Content-Type": "application/json" },
      body: JSON.stringify({ jobId: id }),
    }),
  );
  const list = asRecord(payload?.result)?.jobList;
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => asRecord(asRecord(item)?.jobResult))
    .filter((job): job is Record<string, unknown> => Boolean(job));
}

const JOB_BOARDS = [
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

function isJobBoard(url: string) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return JOB_BOARDS.some((board) => host === board || host.endsWith(`.${board}`));
  } catch {
    return true;
  }
}

function employerLinksFromJob(job: Record<string, unknown> | null) {
  if (!job) return [];
  return httpLinks(job.applyLink, job.originalUrl).filter((link) => !isJobBoard(link));
}

function employerLinkForJob(jobs: Record<string, unknown>[], id: string) {
  const job = jobs.find((item) => textOf(item.jobId) === id);
  return employerLinksFromJob(job ?? null)[0] ?? "";
}

async function employerLinkFromNeighbors(id: string, neighbors: Record<string, unknown>[]) {
  const ids = neighbors
    .map((job) => textOf(job.jobId))
    .filter((jobId) => jobId && jobId !== id)
    .slice(0, 4);
  const lists = await Promise.all(ids.map((jobId) => jobrightSimilar(jobId)));
  for (const list of lists) {
    const link = employerLinkForJob(list, id);
    if (link) return link;
  }
  return "";
}

async function jobrightSearch(title: string) {
  const payload = asRecord(
    await readJson(
      "https://swan-api.jobright.ai/swan/recommend/visitor-search?lite=false&count=8&position=0&searchType=job-title&sortCondition=1",
      {
        method: "POST",
        headers: { ...BROWSER_HEADERS, "Content-Type": "application/json" },
        body: JSON.stringify({
          jobTaxonomyList: [{ taxonomyId: "00-00-00", title }],
          jobTitle: title,
          locations: [],
          jobTypes: [],
          seniority: [],
          workModel: [],
          country: "US",
          companies: [],
          excludedCompanies: [],
        }),
      },
    ),
  );
  const list = asRecord(payload?.result)?.jobList;
  if (!Array.isArray(list)) return [];
  return list
    .map((item) => asRecord(asRecord(item)?.jobResult))
    .filter((job): job is Record<string, unknown> => Boolean(job));
}

async function loadJobright(url: string): Promise<PlatformJob | null> {
  const id = jobrightId(url);
  if (!id) return null;
  const payload = await readJson(`https://swan-api.jobright.ai/swan/share/job/${encodeURIComponent(id)}`, {
    headers: BROWSER_HEADERS,
  });
  const parsed = jobrightFromShare(payload);
  if (!parsed) return null;
  if (parsed.applyLinks.length) return parsed;
  const similar = await jobrightSimilar(id);
  const fromList = employerLinkForJob(similar, id);
  const fromNeighbors = fromList ? "" : await employerLinkFromNeighbors(id, similar);
  const applyLinks = [...new Set([fromList, fromNeighbors].filter(Boolean))];
  return { ...parsed, applyLinks };
}

function stripTags(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

function linkedinField(html: string, pattern: RegExp) {
  const match = html.match(pattern)?.[1] ?? "";
  return stripTags(match);
}

function linkedinJsonField(html: string, key: string) {
  const match = html.match(new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\])+)"`));
  if (!match?.[1]) return "";
  try {
    return stripTags(JSON.parse(`"${match[1]}"`));
  } catch {
    return stripTags(match[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/"));
  }
}

function firstLinkedInField(html: string, patterns: RegExp[]) {
  for (const pattern of patterns) {
    const value = linkedinField(html, pattern);
    if (value && !/^\d{5,}$/.test(value)) return value;
  }
  return "";
}

export function parseLinkedInPosting(html: string) {
  const title = firstLinkedInField(html, [
    /top-card-layout__title[^>]*>([\s\S]*?)<\/h[1-6]>/i,
    /topcard__title[^>]*>([\s\S]*?)<\/h[1-6]>/i,
    /<h[12][^>]*class="[^"]*(?:top-card|topcard)[^"]*"[^>]*>([\s\S]*?)<\/h[12]>/i,
  ]);
  const company =
    firstLinkedInField(html, [
      /topcard__org-name-link[^>]*>([\s\S]*?)<\/a>/i,
      /topcard__flavor--black-link[^>]*>([\s\S]*?)<\/a>/i,
    ]) ||
    linkedinJsonField(html, "companyName") ||
    html.match(/<title[^>]*>([^<]{2,80}?)\s+hiring\s+/i)?.[1]?.trim() ||
    "";
  return {
    title,
    company,
    location: firstLinkedInField(html, [/topcard__flavor--bullet[^>]*>([\s\S]*?)<\//i]),
    workplace: firstLinkedInField(html, [
      /Workplace type[\s\S]{0,400}?description__job-criteria-text[^>]*>([\s\S]*?)</i,
    ]),
    description: firstLinkedInField(html, [/show-more-less-html__markup[^>]*>([\s\S]*?)<\/div>/i]),
  };
}

async function loadLinkedIn(url: string): Promise<PlatformJob | null> {
  const id = linkedinId(url);
  if (!id) return null;
  const page = await readText(`https://www.linkedin.com/jobs-guest/jobs/api/jobPosting/${id}`);
  if (!page.html) return blankPlatform({ blocked: page.blocked });
  const html = page.html;
  const posting = parseLinkedInPosting(html);

  return blankPlatform({
    applyLinks: [],
    title: posting.title,
    company: posting.company,
    location: posting.location,
    remote: remoteFromWorkplace(posting.workplace),
    html,
    text: [posting.title, posting.company, posting.workplace, posting.description].filter(Boolean).join("\n"),
  });
}

function remoteFromWorkplace(value: string) {
  const workplace = value.toLowerCase();
  if (!workplace) return "";
  if (workplace.includes("hybrid")) return "Hybrid";
  if (workplace.includes("on-site") || workplace.includes("onsite")) return "On-site";
  if (workplace.includes("remote")) return "Fully remote";
  return "";
}

const APPLY_KEYS = new Set([
  "companyApplyUrl",
  "applyUrl",
  "externalApplyUrl",
  "easyApplyUrl",
  "companyApplyLink",
  "originalUrl",
  "applyLink",
]);

function collectRecords(value: unknown) {
  const found: Record<string, unknown>[] = [];
  const seen = new Set<unknown>();
  const visit = (node: unknown, depth: number) => {
    if (depth > 8 || found.length > 400 || !node || typeof node !== "object") return;
    if (seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const item of node) visit(item, depth + 1);
      return;
    }
    const record = node as Record<string, unknown>;
    found.push(record);
    for (const child of Object.values(record)) visit(child, depth + 1);
  };
  visit(value, 0);
  return found;
}

function descriptionText(record: Record<string, unknown>) {
  if (typeof record.description === "string") return record.description.trim();
  const nested = asRecord(record.description);
  return textOf(nested?.text) || textOf(nested?.attributedText);
}

function cleanCompanyName(value: string) {
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || text.length > 120 || /^urn:/i.test(text) || /^https?:\/\//i.test(text)) return "";
  if (/^(linkedin|jobright|indeed|jobs?|search|apply|easy apply|promoted|careers?)$/i.test(text)) return "";
  return text;
}

function namedCompany(record: Record<string, unknown> | null) {
  if (!record) return "";
  for (const key of ["companyName", "localizedName", "name"]) {
    const found = cleanCompanyName(textOf(record[key]));
    if (found) return found;
  }
  return "";
}

function companyUrns(value: unknown, urns: string[], depth = 0) {
  if (depth > 6 || urns.length > 24) return;
  if (typeof value === "string") {
    if (/^urn:/i.test(value) && /company/i.test(value)) urns.push(value);
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) companyUrns(item, urns, depth + 1);
    return;
  }
  const record = asRecord(value);
  if (!record) return;
  for (const [key, child] of Object.entries(record)) {
    if (key === "$type" || key === "$recipeTypes") continue;
    if (/company/i.test(key) || key.startsWith("*")) companyUrns(child, urns, depth + 1);
  }
}

function companyFromDetails(value: unknown, depth = 0, key = ""): string {
  if (depth > 6) return "";
  const record = asRecord(value);
  if (!record) return "";
  const explicit = cleanCompanyName(textOf(record.companyName) || textOf(record.localizedName));
  if (explicit) return explicit;
  const typed = /company/i.test(`${textOf(record.$type)} ${textOf(record.entityUrn)} ${key}`);
  const named = cleanCompanyName(textOf(record.name));
  if (named && typed) return named;
  for (const [childKey, child] of Object.entries(record)) {
    const found = companyFromDetails(child, depth + 1, childKey);
    if (found) return found;
  }
  return "";
}

function companyFromRecords(records: Record<string, unknown>[], job: Record<string, unknown>) {
  const nested = companyFromDetails(job.companyDetails) || cleanCompanyName(textOf(job.companyName));
  if (nested) return nested;

  const urns: string[] = [];
  companyUrns(job.companyDetails, urns);
  companyUrns(job["*companyDetails"], urns);
  companyUrns(job.company, urns);
  companyUrns(job["*company"], urns);
  const wanted = new Set(urns);
  const wantedIds = new Set(urns.map((urn) => urn.match(/company:(\d+)/i)?.[1] || "").filter(Boolean));
  for (const record of records) {
    const urn = textOf(record.entityUrn);
    const id = urn.match(/company:(\d+)/i)?.[1] || "";
    if (!urn || (!wanted.has(urn) && !(id && wantedIds.has(id)))) continue;
    const named = namedCompany(record);
    if (named) return named;
  }

  if (wanted.size === 0) {
    const companies = records.filter((item) => {
      const type = textOf(item.$type);
      return /company/i.test(type) && !/school|university/i.test(type) && namedCompany(item);
    });
    if (companies.length === 1) return namedCompany(companies[0]);
  }
  return "";
}

function applyLinksFrom(records: Record<string, unknown>[]) {
  const links: string[] = [];
  for (const record of records) {
    for (const [key, value] of Object.entries(record)) {
      if (!APPLY_KEYS.has(key)) continue;
      for (const link of httpLinks(value)) {
        if (!isJobBoard(link)) links.push(link);
      }
    }
  }
  return [...new Set(links)];
}

function listedAt(value: unknown) {
  if (typeof value === "number" && Number.isFinite(value)) {
    const ms = value < 10_000_000_000 ? value * 1000 : value;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString();
  }
  return textOf(value);
}

function workplaceLabel(value: unknown) {
  const text = textOf(value);
  if (!text || /^urn:/i.test(text)) return "";
  return text;
}

function workplaceFromLinkedIn(records: Record<string, unknown>[], job: Record<string, unknown>) {
  const names = [
    workplaceLabel(job.workplaceType),
    workplaceLabel(job.formattedWorkplaceType),
    workplaceLabel(asRecord(job.workplaceType)?.localizedName),
    workplaceLabel(asRecord(job.formattedWorkplaceType)?.localizedName),
  ];
  const urns = new Set<string>();
  for (const value of [job.workplaceTypes, job.workplaceTypeUrns, job.workplaceType]) {
    const items = Array.isArray(value) ? value : [value];
    for (const item of items) {
      const urn = textOf(item) || textOf(asRecord(item)?.entityUrn) || textOf(asRecord(item)?.["*workplaceType"]);
      if (/^urn:/i.test(urn)) urns.add(urn);
      const nested = workplaceLabel(asRecord(item)?.localizedName) || workplaceLabel(item);
      if (nested) names.push(nested);
    }
  }
  for (const record of records) {
    const type = textOf(record.$type);
    const urn = textOf(record.entityUrn);
    const name = workplaceLabel(record.localizedName) || workplaceLabel(record.name);
    if (!name) continue;
    if (/workplace/i.test(type) || (urn && urns.has(urn))) names.push(name);
  }
  return [...new Set(names.filter(Boolean))].join(" ");
}

function linkedinFromVoyager(payload: unknown): PlatformJob | null {
  const records = collectRecords(payload);
  let best: { score: number; record: Record<string, unknown>; title: string; description: string; location: string } | null = null;
  for (const record of records) {
    const title = textOf(record.title);
    if (!title || title.length > 180) continue;
    const description = descriptionText(record);
    const location = textOf(record.formattedLocation);
    let score = 2;
    if (description.length > 40) score += 4;
    if (location) score += 1;
    if (record.entityUrn || record.jobPostingId || record.trackingUrn) score += 2;
    if (record.applyMethod || record.companyDetails) score += 1;
    if (!best || score > best.score) best = { score, record, title, description, location };
  }
  if (!best || best.score < 4) return null;
  const company = companyFromRecords(records, best.record);
  const workplace = workplaceFromLinkedIn(records, best.record);
  const labeled = remoteFromWorkplace(workplace);
  return blankPlatform({
    applyLinks: applyLinksFrom(records),
    title: best.title,
    company,
    location: best.location,
    remote: labeled || (best.record.workRemoteAllowed === true ? "Fully remote" : ""),
    posted: listedAt(best.record.listedAt) || listedAt(best.record.originalListedAt),
    text: [best.title, company, best.location, workplace, best.description].filter(Boolean).join("\n"),
  });
}

export function platformJobFromSession(source: string, payload: unknown): PlatformJob | null {
  if (!payload || typeof payload !== "object") return null;
  if (source === "jobright") return jobrightFromShare(payload);
  if (source === "linkedin") return linkedinFromVoyager(payload);
  return null;
}

const HTML_PLATFORMS = [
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

async function loadPublicHtml(url: string): Promise<PlatformJob> {
  const page = await readText(url);
  if (!page.html) return blankPlatform({ blocked: page.blocked });
  return blankPlatform({
    html: page.html,
    text: stripTags(page.html).slice(0, 8000),
  });
}

export async function loadPlatformJob(url: string): Promise<PlatformJob | null> {
  const host = hostOf(url);
  if (host.endsWith("jobright.ai")) return loadJobright(url);
  if (host.endsWith("linkedin.com")) return loadLinkedIn(url);
  if (HTML_PLATFORMS.some((platform) => host === platform || host.endsWith(`.${platform}`))) {
    return loadPublicHtml(url);
  }
  return null;
}
