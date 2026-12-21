import { asPermissions } from "@/lib/account-permissions";
import type { ApiKeyPurpose } from "@/lib/api-key-purpose";
import { prisma } from "@/lib/prisma";

const PURPOSE_ALIASES: Record<ApiKeyPurpose, string[]> = {
  jobgather: ["jobgather", "job gather"],
  resume: ["resume", "Resume"],
  QA: ["QA", "qa"],
};

export async function adminAccountIdForProfile(profileId: string) {
  const holds = await prisma.accountProfile.findMany({
    where: { profileId },
    orderBy: { createdAt: "asc" },
    select: {
      account: { select: { id: true, permission: true } },
    },
  });
  const admin = holds.find((hold) => asPermissions(hold.account.permission).includes("admin"));
  return admin?.account.id ?? "";
}

export async function apiKeyFor(purpose: ApiKeyPurpose, accountId = "") {
  const aliases = PURPOSE_ALIASES[purpose];
  if (accountId) {
    const owned = await prisma.apiKey.findFirst({
      where: { accountId, purpose: { in: aliases } },
    });
    if (owned?.value.trim() && owned.model.trim()) return owned;
  }
  const shared = await prisma.apiKey.findFirst({
    where: { accountId: "", purpose: { in: aliases } },
  });
  if (shared?.value.trim() && shared.model.trim()) return shared;
  return null;
}

export async function adminAccountForApiKey(accountId: string) {
  if (!accountId) return null;
  const account = await prisma.account.findUnique({
    where: { id: accountId },
    select: { id: true, name: true, email: true, permission: true },
  });
  if (!account || !asPermissions(account.permission).includes("admin")) return null;
  return account;
}

export function apiKeyAccountName(account: { name: string; email: string } | null | undefined) {
  if (!account) return "Shared";
  return account.name.trim() || account.email;
}
