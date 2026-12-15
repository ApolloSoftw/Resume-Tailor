import { normalizeJobUrl, sameJobLink, sameJobPlatform } from "@/lib/job-check";
import { prisma } from "@/lib/prisma";

function linkKeys(url: string) {
  const normalized = normalizeJobUrl(url);
  if (!normalized) return [];
  const trimmed = normalized.replace(/\/$/, "");
  return [...new Set([normalized, trimmed, `${trimmed}/`])];
}

export async function findDuplicateJob(input: {
  companyApplicationLink?: string;
  platform?: string;
  platformKey?: string;
}) {
  const originalKeys = linkKeys(input.companyApplicationLink ?? "");
  const platform = input.platform?.trim() ?? "";
  const platformKey = input.platformKey?.trim() ?? "";
  if (originalKeys.length === 0 && !(platform && platformKey)) return null;

  const rows = await prisma.jobUrl.findMany({
    where: {
      OR: [
        ...(originalKeys.length > 0 ? [{ companyApplicationLink: { in: originalKeys } }] : []),
        ...(platformKey ? [{ jobPlatformLink: platformKey }] : []),
      ],
    },
    orderBy: { addedAt: "desc" },
  });

  return (
    rows.find((row) => {
      if (originalKeys.some((key) => sameJobLink(row.companyApplicationLink, key))) return true;
      return Boolean(platform && platformKey && row.jobPlatformLink === platformKey && sameJobPlatform(row.platform, platform));
    }) ?? null
  );
}

export function savedJobStatus(job: {
  id: string;
  role: string;
  stack: string;
  remote: string;
  clearanceStatus: string;
  platform: string;
  company: string;
  companyApplicationLink: string;
  jobPlatformLink: string;
  jobPostedDate: Date | null;
}, pasted: string) {
  return {
    duplicate: true as const,
    jobId: job.id,
    url: pasted,
    title: job.role,
    techStack: job.stack
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean),
    remote: job.remote,
    securityClearance: job.clearanceStatus,
    source: "url" as const,
    platform: job.platform,
    company: job.company,
    role: job.role,
    originalUrl: job.companyApplicationLink,
    platformUrl: job.jobPlatformLink,
    postedDate: job.jobPostedDate?.toISOString() ?? null,
  };
}
