import { ResumeStyleList } from "@/admin/ResumeStyleList";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const styles = await prisma.resumeStyle.findMany({
    orderBy: [{ createdAt: "asc" }, { name: "asc" }],
    select: { id: true, name: true, previewPdf: true },
  });

  return <ResumeStyleList styles={styles} />;
}
