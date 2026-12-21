import { companyNameFromUrl } from "@/lib/company-name";
import {
  checkJobUrl,
  isJobPlatformUrl,
  jobLabel,
  normalizeJobUrl,
  platformFromUrl,
  platformJobKey,
  type SignedInJob,
} from "@/lib/job-check";
import { techSkillForRole } from "@/lib/job-skill-match";
import { bannedCompanyFor, bannedCompanyMessage } from "@/lib/banned-companies";
import { findDuplicateJob, savedJobStatus } from "@/lib/job-url-match";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

function signedInJob(source: unknown, payload: unknown): SignedInJob | null {
  if (source !== "linkedin" && source !== "jobright") return null;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  try {
    if (JSON.stringify(payload).length > 900_000) return null;
  } catch {
    return null;
  }
  return { source, payload };
}

async function companyOnSavedJob(
  job: { id: string; company: string; companyApplicationLink: string },
  pageCompany: string,
) {
  const stored = job.company.trim();
  if (stored) return stored;
  const fromPage = job.companyApplicationLink ? await companyNameFromUrl(job.companyApplicationLink) : "";
  const company = fromPage || jobLabel(pageCompany);
  if (!company) return "";
  await prisma.jobUrl.update({ where: { id: job.id }, data: { company } });
  return company;
}

export async function POST(request: Request) {
  const auth = await requirePortal("JOB_GATHER");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as {
    url?: string;
    originalJobPost?: string;
    company?: string;
    role?: string;
    sessionSource?: string;
    sessionPayload?: unknown;
  };
  const url = normalizeJobUrl(body.url ?? "");
  if (!url) {
    return NextResponse.json({ error: "Enter a valid job link." }, { status: 400 });
  }

  const fromPlatform = isJobPlatformUrl(url);
  const skills = await prisma.techSkill.findMany({ select: { id: true, name: true } });
  const existing = await findDuplicateJob({
    companyApplicationLink: fromPlatform ? "" : url,
    platform: fromPlatform ? platformFromUrl(url) : "",
    platformKey: fromPlatform ? platformJobKey(url) : "",
  });
  const pageCompany = typeof body.company === "string" ? body.company.slice(0, 200) : "";
  const pageRole = typeof body.role === "string" ? body.role.slice(0, 200) : "";
  if (existing) {
    const company = await companyOnSavedJob(existing, pageCompany);
    const saved = savedJobStatus({ ...existing, company }, url);
    const stored = skills.find((skill) => skill.id === existing.stack);
    return NextResponse.json(
      await withBannedCompany({
        ...saved,
        techStack: stored ? [stored.name] : [],
        techSkillId: stored?.id ?? "",
        reviewRequired: false,
        reviewReason: "",
        employerCandidates: [],
      }),
    );
  }

  const originalJobPost = typeof body.originalJobPost === "string" ? body.originalJobPost.slice(0, 2000) : "";
  const signedIn = signedInJob(body.sessionSource, body.sessionPayload);
  const result = await checkJobUrl(url, originalJobPost, { company: pageCompany, role: pageRole }, signedIn);
  const chosen = techSkillForRole(skills, result.engineerRole);
  const checked = {
    ...result,
    techStack: chosen ? [chosen.name] : [],
    techSkillId: chosen?.id ?? "",
  };
  const match = await findDuplicateJob({
    companyApplicationLink: result.originalUrl || (fromPlatform ? "" : url),
    platform: fromPlatform ? result.platform || platformFromUrl(url) : "",
    platformKey: fromPlatform ? platformJobKey(url) || result.platformUrl : "",
  });
  if (match) {
    const company = await companyOnSavedJob(match, pageCompany);
    const saved = savedJobStatus({ ...match, company }, url);
    const stored = skills.find((skill) => skill.id === match.stack);
    return NextResponse.json(
      await withBannedCompany({
        ...saved,
        techStack: stored ? [stored.name] : [],
        techSkillId: stored?.id ?? "",
        reviewRequired: false,
        reviewReason: "",
        employerCandidates: [],
      }),
    );
  }

  return NextResponse.json(await withBannedCompany({ ...checked, duplicate: false, jobId: null }));
}

async function withBannedCompany<T extends { company?: string; notice?: string }>(payload: T) {
  const company = payload.company?.trim() || "";
  const banned = company ? await bannedCompanyFor(company) : null;
  if (!banned) return { ...payload, bannedCompany: false };
  return {
    ...payload,
    bannedCompany: true,
    notice: bannedCompanyMessage(banned.name),
  };
}
