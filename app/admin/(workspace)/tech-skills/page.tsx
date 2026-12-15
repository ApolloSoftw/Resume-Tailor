import { TechSkillList } from "@/admin/TechSkillList";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const skills = await prisma.techSkill.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true },
  });

  return <TechSkillList skills={skills} />;
}
