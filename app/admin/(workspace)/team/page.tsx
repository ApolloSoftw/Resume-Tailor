import { TeamList } from "@/admin/TeamList";
import { memberSelect, presentMember } from "@/lib/team-member";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const members = await prisma.account.findMany({
    orderBy: { createdAt: "asc" },
    select: memberSelect,
  });

  return <TeamList members={members.map(presentMember)} />;
}
