import { rememberBoardFromEmployerUrl } from "@/lib/employer/boards";
import {
  employerApplyLink,
  isJobPlatformUrl,
  normalizeJobUrl,
  parsePostedDate,
  platformFromUrl,
  platformJobKey,
} from "@/lib/job-check";
import { findDuplicateJob } from "@/lib/job-url-match";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { syncJobToSheets } from "@/lib/sync-job-sheets";
import { NextResponse } from "next/server";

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
  const alreadySaved = await findDuplicateJob({
    companyApplicationLink: savedOriginal,
    platform: fromPlatform ? savedPlatform : "",
    platformKey: fromPlatform ? platformLink : "",
  });

  const requestedSkillId = body.techSkillId?.trim() ?? "";
  const skill = requestedSkillId
    ? await prisma.techSkill.findUnique({ where: { id: requestedSkillId }, select: { id: true } })
    : null;
  if (requestedSkillId && !skill) {
    return NextResponse.json({ error: "That tech skill was not found." }, { status: 400 });
  }

  let jobUrl = alreadySaved;
  if (!jobUrl) {
    const owner =
      (await prisma.user.findUnique({ where: { id: auth.id } })) ??
      (await prisma.user.findUnique({ where: { email: auth.email } }));

    jobUrl = await prisma.jobUrl.create({
      data: {
        platform: savedPlatform,
        companyApplicationLink: savedOriginal,
        company: body.company?.trim() || "",
        role: body.role?.trim() || body.title?.trim() || "",
        jobPlatformLink: platformLink,
        stack: skill?.id ?? "",
        remote: body.remote?.trim() || "",
        clearanceStatus: body.securityClearance?.trim() || "",
        jobPostedDate: postedDate ? new Date(postedDate) : null,
        addedById: owner?.id ?? null,
      },
    });
    await rememberBoardFromEmployerUrl(body.company?.trim() || "", savedOriginal).catch(() => undefined);
  }

  const sheet = await syncJobToSheets(jobUrl.id, auth, Boolean(alreadySaved));
  return NextResponse.json({ jobUrl, ...sheet });
}
