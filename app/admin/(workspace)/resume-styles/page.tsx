import { ResumeStyleList } from "@/admin/ResumeStyleList";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const styles = await prisma.resumeStyle.findMany({
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
    select: { id: true, name: true, previewPdf: true, driveFileId: true, updatedAt: true },
  });

  return (
    <ResumeStyleList
      styles={styles.map((style) => ({
        id: style.id,
        name: style.name,
        previewPdf: style.previewPdf,
        hasFile: Boolean(style.driveFileId),
        updatedAt: style.updatedAt.toISOString(),
      }))}
    />
  );
}
