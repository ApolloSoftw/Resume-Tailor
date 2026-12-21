import { parseAdminJobUrlInput, serializeAdminJobUrls, serializeOneAdminJobUrl } from "@/lib/admin-job-url";
import { bannedCompanyFor, bannedCompanyMessage } from "@/lib/banned-companies";
import { recordActivity, jobActivityDetail } from "@/lib/activity";
import { findDuplicateJob } from "@/lib/job-url-match";
import { prisma } from "@/lib/prisma";
import { requirePortal } from "@/lib/require-portal";
import { NextResponse } from "next/server";

export async function GET() {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const [jobs, skills] = await Promise.all([
    prisma.jobUrl.findMany({ orderBy: { addedAt: "desc" } }),
    prisma.techSkill.findMany({ select: { id: true, name: true } }),
  ]);
  const names = new Map(skills.map((skill) => [skill.id, skill.name]));

  return NextResponse.json({
    jobs: await serializeAdminJobUrls(jobs, names),
  });
}

export async function POST(request: Request) {
  const auth = await requirePortal("ADMIN");
  if (auth instanceof NextResponse) return auth;

  const parsed = parseAdminJobUrlInput((await request.json()) as Record<string, unknown>);
  if ("error" in parsed) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  if (parsed.data.stack) {
    const skill = await prisma.techSkill.findUnique({
      where: { id: parsed.data.stack },
      select: { id: true },
    });
    if (!skill) {
      return NextResponse.json({ error: "That tech stack was not found." }, { status: 400 });
    }
  }

  const duplicate =
    (await findDuplicateJob({
      companyApplicationLink: parsed.data.companyApplicationLink,
      platform: parsed.data.platform,
      platformKey: parsed.data.jobPlatformLink,
    })) ||
    (parsed.data.jobPlatformLink
      ? await prisma.jobUrl.findFirst({ where: { jobPlatformLink: parsed.data.jobPlatformLink } })
      : null);
  if (duplicate) {
    return NextResponse.json({ error: "That job URL is already saved." }, { status: 409 });
  }

  const banned = await bannedCompanyFor(parsed.data.company);
  if (banned) {
    return NextResponse.json({ error: bannedCompanyMessage(banned.name) }, { status: 400 });
  }

  const job = await prisma.jobUrl.create({
    data: {
      ...parsed.data,
      finderId: auth.id,
    },
  });
  await recordActivity({
    actorId: auth.id,
    actorName: auth.name,
    action: "Added job URL",
    detail: jobActivityDetail(job.company, job.role),
  });

  return NextResponse.json({
    job: await serializeOneAdminJobUrl(job),
  });
}
