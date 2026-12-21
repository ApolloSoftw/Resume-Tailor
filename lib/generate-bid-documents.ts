import { adminAccountIdForProfile } from "@/lib/api-key";
import { withLock } from "@/lib/async-lock";
import { generateCoverLetter } from "@/lib/cover-letter";
import { asEducation, asWorkHistory, profilePlace } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";
import { generateTailoredResume, jobPostingText } from "@/lib/resume-generate";
import { resumeJobLink } from "@/lib/resume-job-link";
import { after } from "next/server";

export type BidDocumentResult = {
  resumeLink: string;
  coverLetterLink: string;
  cost: number;
  error?: string;
  status: number;
};

const running = new Map<string, Promise<BidDocumentResult>>();

function basicPromptForJob(
  assignments: { techSkill: { id: string; basicPrompt: string } }[],
  stack: string,
) {
  const skills = assignments.map((assignment) => assignment.techSkill);
  return (skills.find((skill) => skill.id === stack) ?? skills[0])?.basicPrompt ?? "";
}

function savedText(value: string) {
  const text = value.trim();
  return text && text.toLowerCase() !== "none" ? text : "";
}

function result(id: string, cost: number, resumeJson: string, coverLetterJson: string, error = "", status = 200): BidDocumentResult {
  return {
    resumeLink: savedText(resumeJson) ? "saved" : "",
    coverLetterLink: savedText(coverLetterJson) ? `/api/bid/results/${id}/cover-letter` : "",
    cost,
    error: error || undefined,
    status,
  };
}

export function generateBidDocument(id: string) {
  const current = running.get(id);
  if (current) return current;
  const task = withLock("bid-documents", () => generateOne(id)).finally(() => {
    if (running.get(id) === task) running.delete(id);
  });
  running.set(id, task);
  return task;
}

export function scheduleBidDocuments(ids: string[]) {
  const pending = [...new Set(ids.filter(Boolean))];
  if (pending.length === 0) return;
  const work = async () => {
    for (const id of pending) {
      try {
        const generated = await generateBidDocument(id);
        if (generated.error) console.error(`Bid ${id} document was not saved: ${generated.error}`);
      } catch (error) {
        const message = error instanceof Error ? error.message : "Document generation failed.";
        console.error(`Bid ${id} document was not saved: ${message}`);
      }
    }
  };
  try {
    after(work);
  } catch {
    void work();
  }
}

async function generateOne(id: string): Promise<BidDocumentResult> {
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      jobUrl: true,
      profile: {
        include: {
          techSkills: { include: { techSkill: { select: { id: true, basicPrompt: true } } } },
        },
      },
    },
  });
  if (!bid || bid.profile.deletedStatus) {
    return result(id, 0, "", "", "That bid was not found.", 404);
  }

  let resumeJson = savedText(bid.resumeJson);
  let coverLetterJson = savedText(bid.coverLetterJson);
  if (resumeJson && coverLetterJson) {
    return result(id, bid.cost, resumeJson, coverLetterJson);
  }

  const url = resumeJobLink({
    platform: bid.jobUrl.platform,
    jobPlatformLink: bid.jobUrl.jobPlatformLink,
    companyApplicationLink: bid.jobUrl.companyApplicationLink,
  });
  if (!url) {
    return result(id, bid.cost, resumeJson, coverLetterJson, "This job has no link to tailor from.", 400);
  }

  const posting = await jobPostingText(url);
  const profile = bid.profile;
  const accountId = await adminAccountIdForProfile(profile.id);
  let cost = bid.cost;

  if (!resumeJson) {
    const location = profilePlace(profile.city, profile.state, "");
    const generated = await generateTailoredResume(
      {
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        location,
        linkedinUrl: profile.linkedinUrl,
        basicPrompt: basicPromptForJob(profile.techSkills, bid.jobUrl.stack),
        summaryPrompt: profile.summaryPrompt,
        includeSummary: profile.includeSummary,
        techSkillPrompt: profile.techSkillPrompt,
        includeTechSkills: profile.includeTechSkills,
        jobs: asWorkHistory(profile.workHistory),
        education: asEducation(profile.education),
      },
      {
        url,
        company: bid.jobUrl.company,
        role: bid.jobUrl.role,
        posting,
      },
      accountId,
    );
    if ("error" in generated) {
      if (generated.cost) {
        const updated = await prisma.jobProfile.update({
          where: { id },
          data: { cost: { increment: generated.cost } },
          select: { cost: true },
        });
        cost = updated.cost;
      }
      return result(id, cost, "", "", generated.error, 502);
    }
    resumeJson = generated.json;
    const updated = await prisma.jobProfile.update({
      where: { id },
      data: { resumeJson, cost: { increment: generated.cost } },
      select: { cost: true },
    });
    cost = updated.cost;
  }

  if (!coverLetterJson) {
    const letter = await generateCoverLetter({
      resume: resumeJson,
      company: bid.jobUrl.company,
      role: bid.jobUrl.role,
      posting,
      accountId,
    });
    if ("error" in letter) {
      if (letter.cost) {
        const updated = await prisma.jobProfile.update({
          where: { id },
          data: { cost: { increment: letter.cost } },
          select: { cost: true },
        });
        cost = updated.cost;
      }
      return result(id, cost, resumeJson, "", letter.error, 502);
    }
    coverLetterJson = letter.json;
    const updated = await prisma.jobProfile.update({
      where: { id },
      data: { coverLetterJson, cost: { increment: letter.cost } },
      select: { cost: true },
    });
    cost = updated.cost;
  }

  return result(id, cost, resumeJson, coverLetterJson);
}
