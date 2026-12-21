import { DriveActionError, downloadDriveFile } from "@/lib/google-resume-style";
import { buildCoverLetterPdf, buildTailoredResumePdf, type CoverLetterProfile } from "@/lib/resume-pdf";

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
  styleConnectionId: string;
  styleFileId: string;
  profileName: string;
}) {
  const resumeJson = input.resumeJson.trim();
  if (!resumeJson || resumeJson.toLowerCase() === "none") {
    return { error: "Generate a resume before downloading it.", status: 400 as const };
  }
  if (!input.styleFileId) {
    return { error: "Choose a resume style for this profile.", status: 400 as const };
  }
  try {
    const styleBytes = await downloadDriveFile(input.styleConnectionId, input.styleFileId);
    if (!styleBytes) return { error: "The selected resume style could not be loaded.", status: 502 as const };
    const built = await buildTailoredResumePdf(resumeJson, styleBytes, input.profileName);
    if ("error" in built) return { error: built.error, status: 400 as const };
    return built;
  } catch (error) {
    return { error: pdfErrorMessage(error, "Could not build this resume PDF."), status: 502 as const };
  }
}

export async function tailoredCoverLetterFile(input: {
  coverLetterJson: string;
  styleConnectionId: string;
  styleFileId: string;
  profile: CoverLetterProfile;
  dateLabel: string;
}) {
  const coverLetterJson = input.coverLetterJson.trim();
  if (!coverLetterJson || coverLetterJson.toLowerCase() === "none") {
    return { error: "Generate a cover letter before downloading it.", status: 400 as const };
  }
  if (!input.styleFileId) {
    return { error: "Choose a cover letter style for this profile.", status: 400 as const };
  }
  try {
    const styleBytes = await downloadDriveFile(input.styleConnectionId, input.styleFileId);
    if (!styleBytes) return { error: "The selected cover letter style could not be loaded.", status: 502 as const };
    const built = await buildCoverLetterPdf(coverLetterJson, styleBytes, input.profile, input.dateLabel);
    if ("error" in built) return { error: built.error, status: 400 as const };
    return built;
  } catch (error) {
    return { error: pdfErrorMessage(error, "Could not build this cover letter PDF."), status: 502 as const };
  }
}
