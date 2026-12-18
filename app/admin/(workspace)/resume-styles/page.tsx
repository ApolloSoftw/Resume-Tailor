import { ResumeStyleList, type ResumeStyleItem } from "@/admin/ResumeStyleList";
import { prisma } from "@/lib/prisma";

function toItem(style: {
  id: string;
  name: string;
  previewPdf: string;
  driveFileId: string;
  updatedAt: Date;
}): ResumeStyleItem {
  return {
    id: style.id,
    name: style.name,
    previewPdf: style.previewPdf,
    hasFile: Boolean(style.driveFileId),
    updatedAt: style.updatedAt.toISOString(),
  };
}

export default async function Page() {
  const [resumes, coverLetters] = await Promise.all([
    prisma.resumeStyle.findMany({
      orderBy: [{ createdAt: "asc" }, { name: "asc" }],
      select: { id: true, name: true, previewPdf: true, driveFileId: true, updatedAt: true },
    }),
    prisma.coverLetterStyle.findMany({
      orderBy: [{ createdAt: "asc" }, { name: "asc" }],
      select: { id: true, name: true, previewPdf: true, driveFileId: true, updatedAt: true },
    }),
  ]);

  return <ResumeStyleList resumes={resumes.map(toItem)} coverLetters={coverLetters.map(toItem)} />;
}
