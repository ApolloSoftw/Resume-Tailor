import { TeamList } from "@/admin/TeamList";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const members = await prisma.account.findMany({
    orderBy: { createdAt: "asc" },
    select: { id: true, name: true, email: true, password: true, approved: true },
  });

  return <TeamList members={members} />;
}
