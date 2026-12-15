import type { AtsBoard } from "@/lib/employer/links";
import type { MatchJob } from "@/lib/employer/match";
import { cleanEmployerUrl, isEmployerJobUrl } from "@/lib/employer/links";
import { safeFetch } from "@/lib/employer/network";

function stripTags(value: string) {
  return value
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim();
}

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : null;
}

function textOf(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function jobUrl(raw: string) {
  const cleaned = cleanEmployerUrl(raw);
  return cleaned && isEmployerJobUrl(cleaned, true) ? cleaned : "";
}

export async function jobsOnBoard(board: AtsBoard): Promise<MatchJob[]> {
  if (board.provider === "greenhouse") return greenhouseJobs(board);
  if (board.provider === "lever") return leverJobs(board);
  if (board.provider === "smartrecruiters") return smartrecruitersJobs(board);
  return ashbyJobs(board);
}

async function greenhouseJobs(board: AtsBoard): Promise<MatchJob[]> {
  const response = await safeFetch(
    `${board.apiBase}/v1/boards/${encodeURIComponent(board.boardId)}/jobs?content=true`,
    { accept: "application/json", timeoutMs: 8000 },
  );
  if (!response?.ok) return [];
  let payload: unknown;
  try {
    payload = JSON.parse(response.body);
  } catch {
    return [];
  }
  const jobs = asRecord(payload)?.jobs;
  if (!Array.isArray(jobs)) return [];
  return jobs.flatMap((item) => {
    const job = asRecord(item);
    if (!job) return [];
    const url = jobUrl(textOf(job.absolute_url));
    if (!url) return [];
    const location = asRecord(job.location);
    return [
      {
        url,
        title: textOf(job.title),
        company: "",
        location: textOf(location?.name),
        description: stripTags(textOf(job.content)).slice(0, 4000),
        requisitionId: textOf(job.requisition_id),
      },
    ];
  });
}

async function leverJobs(board: AtsBoard): Promise<MatchJob[]> {
  const response = await safeFetch(`${board.apiBase}/v0/postings/${encodeURIComponent(board.boardId)}?mode=json`, {
    accept: "application/json",
    timeoutMs: 8000,
  });
  if (!response?.ok) return [];
  let payload: unknown;
  try {
    payload = JSON.parse(response.body);
  } catch {
    return [];
  }
  if (!Array.isArray(payload)) return [];
  return payload.flatMap((item) => {
    const job = asRecord(item);
    if (!job) return [];
    const url = jobUrl(textOf(job.applyUrl) || textOf(job.hostedUrl));
    if (!url) return [];
    const categories = asRecord(job.categories);
    return [
      {
        url,
        title: textOf(job.text),
        company: "",
        location: textOf(categories?.location),
        description: textOf(job.descriptionPlain).slice(0, 4000),
        requisitionId: textOf(job.id),
      },
    ];
  });
}

async function smartrecruitersJobs(board: AtsBoard): Promise<MatchJob[]> {
  const response = await safeFetch(
    `${board.apiBase}/v1/companies/${encodeURIComponent(board.boardId)}/postings?limit=100`,
    { accept: "application/json", timeoutMs: 8000 },
  );
  if (!response?.ok) return [];
  let payload: unknown;
  try {
    payload = JSON.parse(response.body);
  } catch {
    return [];
  }
  const jobs = asRecord(payload)?.content;
  if (!Array.isArray(jobs)) return [];
  return jobs.flatMap((item) => {
    const job = asRecord(item);
    if (!job) return [];
    const id = textOf(job.id);
    const url = jobUrl(`https://jobs.smartrecruiters.com/${board.boardId}/${id}`);
    if (!url) return [];
    const location = asRecord(job.location);
    const place = [textOf(location?.city), textOf(location?.region), textOf(location?.country)].filter(Boolean).join(", ");
    return [
      {
        url,
        title: textOf(job.name),
        company: "",
        location: place,
        description: "",
        requisitionId: textOf(job.ref) || id,
      },
    ];
  });
}

async function ashbyJobs(board: AtsBoard): Promise<MatchJob[]> {
  const response = await safeFetch(
    `${board.apiBase}/posting-api/job-board/${encodeURIComponent(board.boardId)}?includeCompensation=true`,
    { accept: "application/json", timeoutMs: 8000 },
  );
  if (!response?.ok) return [];
  let payload: unknown;
  try {
    payload = JSON.parse(response.body);
  } catch {
    return [];
  }
  const jobs = asRecord(payload)?.jobs;
  if (!Array.isArray(jobs)) return [];
  return jobs.flatMap((item) => {
    const job = asRecord(item);
    if (!job) return [];
    const url = jobUrl(textOf(job.applyUrl) || textOf(job.jobUrl));
    if (!url) return [];
    const address = asRecord(asRecord(job.address)?.postalAddress);
    const location = [textOf(address?.addressLocality), textOf(address?.addressRegion), textOf(job.location)]
      .filter(Boolean)
      .join(", ");
    return [
      {
        url,
        title: textOf(job.title),
        company: "",
        location,
        description: stripTags(textOf(job.descriptionHtml)).slice(0, 4000),
        requisitionId: textOf(job.id),
      },
    ];
  });
}
