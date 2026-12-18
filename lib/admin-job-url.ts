import { normalizeJobUrl, platformFromUrl } from "@/lib/job-check";

export type AdminJobUrlInput = {
  company?: string;
  role?: string;
  platform?: string;
  companyApplicationLink?: string;
  jobPlatformLink?: string;
  stack?: string;
  remote?: string;
  clearanceStatus?: string;
  jobPostedDate?: string | null;
};

export type AdminJobUrlRecord = {
  id: string;
  addedAt: Date;
  platform: string;
  companyApplicationLink: string;
  company: string;
  role: string;
  jobPlatformLink: string;
  stack: string;
  remote: string;
  clearanceStatus: string;
  jobPostedDate: Date | null;
};

export function serializeAdminJobUrl(
  job: AdminJobUrlRecord,
  stackName = "",
) {
  return {
    id: job.id,
    addedAt: job.addedAt.toISOString(),
    platform: job.platform,
    companyApplicationLink: job.companyApplicationLink,
    company: job.company,
    role: job.role,
    jobPlatformLink: job.jobPlatformLink,
    stack: job.stack,
    stackName,
    remote: job.remote,
    clearanceStatus: job.clearanceStatus,
    jobPostedDate: job.jobPostedDate ? job.jobPostedDate.toISOString().slice(0, 10) : "",
  };
}

function cleanText(value: unknown, max: number) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

function cleanLink(value: unknown) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw) || raw.includes(".")) {
    return normalizeJobUrl(raw) ?? "";
  }
  return raw.slice(0, 500);
}

function cleanPostedDate(value: unknown) {
  if (value == null || value === "") return null;
  if (typeof value !== "string") return undefined;
  const raw = value.trim();
  if (!raw) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(raw)) return undefined;
  const date = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(date.getTime())) return undefined;
  return date;
}

export function parseAdminJobUrlInput(body: AdminJobUrlInput) {
  const companyApplicationLink = cleanLink(body.companyApplicationLink);
  const jobPlatformLink = cleanLink(body.jobPlatformLink) || cleanText(body.jobPlatformLink, 500);
  if (body.companyApplicationLink?.trim() && !companyApplicationLink) {
    return { error: "Enter a valid company application link." };
  }
  if (!companyApplicationLink && !jobPlatformLink) {
    return { error: "Enter a company application link or a job platform link." };
  }

  const posted = cleanPostedDate(body.jobPostedDate);
  if (posted === undefined) {
    return { error: "Enter the posted date as YYYY-MM-DD." };
  }

  const platformSource = companyApplicationLink || (jobPlatformLink.includes("://") ? jobPlatformLink : "");
  const platform =
    cleanText(body.platform, 80) ||
    (platformSource ? platformFromUrl(platformSource) : "");

  return {
    data: {
      company: cleanText(body.company, 200),
      role: cleanText(body.role, 200),
      platform,
      companyApplicationLink,
      jobPlatformLink,
      stack: cleanText(body.stack, 80),
      remote: cleanText(body.remote, 80),
      clearanceStatus: cleanText(body.clearanceStatus, 80),
      jobPostedDate: posted,
    },
  };
}
