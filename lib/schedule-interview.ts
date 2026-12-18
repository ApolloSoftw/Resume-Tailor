import { recordActivity } from "@/lib/activity";
import { DriveActionError, uploadResumePdf } from "@/lib/google-resume-style";
import { capableHolds } from "@/lib/profile-admin";
import { prisma } from "@/lib/prisma";
import { tailoredResumeFile } from "@/lib/resume-file";

export async function publishInterviewResume(
  id: string,
  options?: { bidDate?: Date; actor?: { id: string; name: string }; detail?: string },
) {
  const bid = await prisma.jobProfile.findUnique({
    where: { id },
    include: {
      jobUrl: { select: { company: true, role: true } },
      profile: {
        include: {
          resumeStyle: { select: { driveFileId: true, googleConnectionId: true } },
          accountHolds: {
            orderBy: { createdAt: "asc" },
            include: { account: { select: { id: true, permission: true } } },
          },
        },
      },
    },
  });
  if (!bid || bid.profile.deletedStatus) {
    return { error: "That application was not found.", status: 404 as const };
  }

  const existingLink = bid.resumePdfLink.trim();
  if (bid.bidStatus === "scheduled_interview" && existingLink.startsWith("http")) {
    return { resumePdfLink: existingLink };
  }

  const holds = capableHolds(bid.profile.accountHolds);
  const holder = holds.find((hold) => hold.accountId === options?.actor?.id)?.account ?? holds[0]?.account;
  if (!holder) {
    return { error: "This profile is not assigned to an account.", status: 400 as const };
  }

  const file = await tailoredResumeFile({
    resumeJson: bid.resumeJson,
    styleConnectionId: bid.profile.resumeStyle?.googleConnectionId ?? "",
    styleFileId: bid.profile.resumeStyle?.driveFileId ?? "",
    profileName: bid.profile.name,
  });
  if (!("pdf" in file)) return { error: file.error, status: file.status };

  try {
    const uploaded = await uploadResumePdf(holder.id, interviewPdfName(bid.profile.name, bid.jobUrl.company, bid.jobUrl.role, bid.id), file.pdf);
    const saved = await prisma.jobProfile.update({
      where: { id },
      data: {
        bidStatus: "scheduled_interview",
        reason: "",
        resumePdfLink: uploaded.link,
        ...(options?.bidDate ? { bidDate: options.bidDate } : {}),
      },
      select: { resumePdfLink: true },
    });
    if (options?.actor) {
      await recordActivity({
        actorId: options.actor.id,
        actorName: options.actor.name,
        action: "Scheduled interview",
        detail: options.detail || `${bid.profile.name} · ${[bid.jobUrl.company, bid.jobUrl.role].filter(Boolean).join(" — ")}`,
        at: options.bidDate,
      });
    }
    return { resumePdfLink: saved.resumePdfLink };
  } catch (error) {
    const message = error instanceof DriveActionError ? error.message : "Could not save this resume PDF to Google Drive.";
    return { error: message, status: 502 as const };
  }
}

function interviewPdfName(profileName: string, company: string, role: string, id: string) {
  const parts = [profileName, company, role]
    .map((part) => part.replace(/[\\/:*?"<>|]+/g, " ").replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const base = (parts.join(" - ") || "Resume").slice(0, 80).trim();
  return `${base} ${id.slice(-6)}.pdf`;
}
