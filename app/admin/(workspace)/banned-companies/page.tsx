import { BannedCompanyList } from "@/admin/BannedCompanyList";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const companies = await prisma.bannedCompany.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true },
  });
  return <BannedCompanyList companies={companies} />;
}
