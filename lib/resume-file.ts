import { DriveActionError, downloadDriveFile } from "@/lib/google-resume-style";
import { buildTailoredResumePdf } from "@/lib/resume-pdf";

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
    const message = error instanceof DriveActionError ? error.message : "Could not build this resume PDF.";
    return { error: message, status: 502 as const };
  }
}
