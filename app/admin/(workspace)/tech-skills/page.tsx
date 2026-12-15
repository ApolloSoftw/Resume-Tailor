import { TechSkillList } from "@/admin/TechSkillList";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const skills = await prisma.techSkill.findMany({
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: { id: true, name: true, basicPrompt: true },
  });

  return (
    <TechSkillList
      skills={skills.map((skill) => ({ id: skill.id, name: skill.name, prompt: skill.basicPrompt }))}
    />
  );
}
