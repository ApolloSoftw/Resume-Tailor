import { DriveActionError } from "@/lib/google-resume-style";
import { buildCoverLetterPdf, buildTailoredResumePdf, type CoverLetterProfile } from "@/lib/resume-pdf";
import { loadStyleSpec, type StoredStyle } from "@/lib/style-config";

function pdfErrorMessage(error: unknown, fallback: string) {
  if (error instanceof DriveActionError) return error.message;
  if (error instanceof Error && error.message === "This Google account needs to be connected again.") {
    return error.message;
  }
  if (error instanceof Error && error.message.startsWith("Add the Google ")) return error.message;
  return fallback;
}

export async function tailoredResumeFile(input: {
  resumeJson: string;
  style: StoredStyle | null | undefined;
  profileName: string;
  linkedin: string;
}) {
  const resumeJson = input.resumeJson.trim();
  if (!resumeJson || resumeJson.toLowerCase() === "none") {
    return { error: "Generate a resume before downloading it.", status: 400 as const };
  }
  if (!input.style?.driveFileId) {
    return { error: "Choose a resume style for this profile.", status: 400 as const };
  }
  try {
    const style = await loadStyleSpec("resume", input.style);
    if (!style.spec) return { error: style.error, status: style.status };
    const built = await buildTailoredResumePdf(resumeJson, style.spec, input.profileName, input.linkedin);
    if ("error" in built) return { error: built.error, status: 400 as const };
    return built;
  } catch (error) {
    return { error: pdfErrorMessage(error, "Could not build this resume PDF."), status: 502 as const };
  }
}

export async function tailoredCoverLetterFile(input: {
  coverLetterJson: string;
  style: StoredStyle | null | undefined;
  profile: CoverLetterProfile;
  dateLabel: string;
  title?: string;
}) {
  const coverLetterJson = input.coverLetterJson.trim();
  if (!coverLetterJson || coverLetterJson.toLowerCase() === "none") {
    return { error: "Generate a cover letter before downloading it.", status: 400 as const };
  }
  if (!input.style?.driveFileId) {
    return { error: "Choose a cover letter style for this profile.", status: 400 as const };
  }
  try {
    const style = await loadStyleSpec("cover", input.style);
    if (!style.spec) return { error: style.error, status: style.status };
    const built = await buildCoverLetterPdf(coverLetterJson, style.spec, { ...input.profile, title: input.title ?? input.profile.title }, input.dateLabel);
    if ("error" in built) return { error: built.error, status: 400 as const };
    return built;
  } catch (error) {
    return { error: pdfErrorMessage(error, "Could not build this cover letter PDF."), status: 502 as const };
  }
}
