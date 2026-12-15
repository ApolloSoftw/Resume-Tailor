import { ProfilesPage } from "@/admin/ProfilesPage";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const [profiles, skills] = await Promise.all([
    prisma.profile.findMany({
      where: { deletedStatus: false },
      orderBy: { createdAt: "asc" },
      include: { techSkill: { select: { id: true, name: true } } },
    }),
    prisma.techSkill.findMany({
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, name: true },
    }),
  ]);

  return (
    <ProfilesPage
      skills={skills}
      profiles={profiles.map((profile) => ({
        id: profile.id,
        name: profile.name,
        email: profile.email,
        phone: profile.phone,
        enabled: profile.enabled,
        addedAt: new Intl.DateTimeFormat("en-US", {
          month: "short",
          day: "numeric",
          year: "numeric",
        }).format(profile.createdAt),
        techSkillId: profile.techSkill?.id ?? null,
        techSkillName: profile.techSkill?.name ?? null,
      }))}
    />
  );
}
