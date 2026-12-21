import { jobActivityDetail, recordActivity } from "@/lib/activity";
import { rememberBoardFromEmployerUrl } from "@/lib/employer/boards";
import { enqueueJobAdd } from "@/lib/job-add-queue";
import {
  employerApplyLink,
  isJobPlatformUrl,
  normalizeJobUrl,
  parsePostedDate,
  platformFromUrl,
  platformJobKey,
} from "@/lib/job-check";
import { bannedCompanyFor, bannedCompanyMessage } from "@/lib/banned-companies";
import { jobAddBlockedMessage, missingJobAddFields, missingJobField } from "@/lib/job-gather-fields";
import { findDuplicateJob } from "@/lib/job-url-match";
import { pendingSeekLimitBlock } from "@/lib/pending-seek-limit";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { syncJobToSheets } from "@/lib/sync-job-sheets";
import { NextResponse } from "next/server";

export const maxDuration = 300;

export async function GET() {
  const auth = await requirePortal("JOB_GATHER");
  if (auth instanceof NextResponse) return auth;

  const jobs = await prisma.job.findMany({
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  return NextResponse.json({
    jobs: jobs.map((job) => ({
      ...job,
      techStack: JSON.parse(job.techStack) as string[],
    })),
  });
}

export async function POST(request: Request) {
  const auth = await requirePortal("JOB_GATHER");
  if (auth instanceof NextResponse) return auth;

  const body = (await request.json()) as {
    url?: string;
    title?: string;
    techStack?: string[];
    techSkillId?: string;
    platform?: string;
    company?: string;
    role?: string;
    originalUrl?: string;
    platformUrl?: string;
    postedDate?: string | null;
    remote?: string;
    securityClearance?: string;
  };

  const pasted = normalizeJobUrl(body.url ?? "");
  if (!pasted) {
    return NextResponse.json({ error: "Enter a valid job link." }, { status: 400 });
  }

  const fromPlatform = isJobPlatformUrl(pasted);
  const original = normalizeJobUrl(body.originalUrl ?? "") ?? "";
  const platformLink = fromPlatform
    ? platformJobKey(pasted) || (body.platformUrl?.includes("://") ? "" : body.platformUrl?.trim() || "")
    : normalizeJobUrl(body.platformUrl ?? "") ?? "";
  const postedDate = parsePostedDate(body.postedDate);
  const savedOriginal = fromPlatform ? employerApplyLink(original, pasted) : original || pasted;
  const savedPlatform = body.platform?.trim() || platformFromUrl(fromPlatform ? pasted : original || pasted);
  const requestedSkillId = body.techSkillId?.trim() ?? "";
  const skill = requestedSkillId
    ? await prisma.techSkill.findUnique({ where: { id: requestedSkillId }, select: { id: true } })
    : null;
  if (requestedSkillId && !skill) {
    return NextResponse.json({ error: "That tech stack was not found." }, { status: 400 });
  }

  const companyName = missingJobField(body.company) ? "" : body.company?.trim().slice(0, 200) || "";
  const roleName = (body.role?.trim() || body.title?.trim() || "").slice(0, 200);
  const savedRole = missingJobField(roleName) ? "" : roleName;

  const saved = await enqueueJobAdd(async () => {
    const alreadySaved = await findDuplicateJob({
      companyApplicationLink: savedOriginal,
      platform: fromPlatform ? savedPlatform : "",
      platformKey: fromPlatform ? platformLink : "",
    });

    const missing = missingJobAddFields({
      company: alreadySaved?.company.trim() || companyName,
      role: alreadySaved?.role.trim() || savedRole,
      applicationLink: alreadySaved?.companyApplicationLink.trim() || savedOriginal,
    });
    if (missing.length > 0) return { blocked: jobAddBlockedMessage(missing) };

    const companyToSave = alreadySaved?.company.trim() || companyName;
    const banned = await bannedCompanyFor(companyToSave);
    if (banned) return { blocked: bannedCompanyMessage(banned.name) };

    const stackId = skill?.id || alreadySaved?.stack || "";
    const seekBlock = await pendingSeekLimitBlock(auth.id, stackId, alreadySaved?.id);
    if (seekBlock) return { blocked: seekBlock };

    let jobUrl = alreadySaved;
    if (jobUrl) {
      const filled: { company?: string; role?: string; companyApplicationLink?: string; stack?: string } = {};
      if (!jobUrl.company.trim() && companyName) filled.company = companyName;
      if (!jobUrl.role.trim() && savedRole) filled.role = savedRole;
      if (!jobUrl.companyApplicationLink.trim() && savedOriginal) filled.companyApplicationLink = savedOriginal;
      if (skill && jobUrl.stack !== skill.id) filled.stack = skill.id;
      if (Object.keys(filled).length > 0) {
        jobUrl = await prisma.jobUrl.update({ where: { id: jobUrl.id }, data: filled });
        if (filled.company || filled.companyApplicationLink) {
          await rememberBoardFromEmployerUrl(jobUrl.company, jobUrl.companyApplicationLink).catch(() => undefined);
        }
      }
    }
    if (!jobUrl) {
      jobUrl = await prisma.jobUrl.create({
        data: {
          platform: savedPlatform,
          companyApplicationLink: savedOriginal,
          company: companyName,
          role: savedRole,
          jobPlatformLink: platformLink,
          stack: skill?.id ?? "",
          remote: body.remote?.trim() || "",
          clearanceStatus: body.securityClearance?.trim() || "",
          jobPostedDate: postedDate ? new Date(postedDate) : null,
          finderId: auth.id,
        },
      });
      await recordActivity({
        actorId: auth.id,
        actorName: auth.name,
        action: "Found job",
        detail: jobActivityDetail(companyName, savedRole),
      });
      await rememberBoardFromEmployerUrl(body.company?.trim() || "", savedOriginal).catch(() => undefined);
    }

    const sheet = await syncJobToSheets(jobUrl.id, auth, Boolean(alreadySaved));
    return { jobUrl, sheet };
  });

  if ("blocked" in saved) {
    return NextResponse.json({ error: saved.blocked }, { status: 400 });
  }
  if (!saved.sheet) {
    return NextResponse.json({ error: "That job was not found." }, { status: 404 });
  }
  return NextResponse.json({ jobUrl: saved.jobUrl, ...saved.sheet });
}
