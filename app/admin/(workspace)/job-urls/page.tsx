import { JobUrlList } from "@/admin/JobUrlList";
import { serializeAdminJobUrls } from "@/lib/admin-job-url";
import { newYorkDateKey } from "@/lib/new-york-day";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const [jobs, skills] = await Promise.all([
    prisma.jobUrl.findMany({ orderBy: { addedAt: "desc" } }),
    prisma.techSkill.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true },
    }),
  ]);
  const names = new Map(skills.map((skill) => [skill.id, skill.name]));

  return <JobUrlList skills={skills} jobs={await serializeAdminJobUrls(jobs, names)} today={newYorkDateKey()} />;
}
