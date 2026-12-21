import { companyNameKey } from "@/lib/banned-company-text";
import { prisma } from "@/lib/prisma";

export { bannedBidMessage, bannedCompanyMessage, companyNameKey } from "@/lib/banned-company-text";

export async function bannedCompanyFor(name: string) {
  const nameKey = companyNameKey(name);
  if (!nameKey) return null;
  return prisma.bannedCompany.findUnique({ where: { nameKey } });
}
