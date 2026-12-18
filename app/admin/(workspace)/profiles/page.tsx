import { ProfilesPage } from "@/admin/ProfilesPage";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const [profiles, skills] = await Promise.all([
    prisma.profile.findMany({
      where: { deletedStatus: false },
      orderBy: { createdAt: "asc" },
      include: {
        techSkills: {
          include: { techSkill: { select: { id: true, name: true, sortOrder: true } } },
        },
      },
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
        zipcode: profile.zipcode,
        enabled: profile.enabled,
        addedAt: new Intl.DateTimeFormat("en-US", {
          timeZone: "America/New_York",
          month: "short",
          day: "numeric",
          year: "numeric",
        }).format(profile.createdAt),
        techSkills: profile.techSkills
          .map((assignment) => assignment.techSkill)
          .sort((left, right) => left.sortOrder - right.sortOrder || left.name.localeCompare(right.name))
          .map((skill) => ({ id: skill.id, name: skill.name })),
      }))}
    />
  );
}
