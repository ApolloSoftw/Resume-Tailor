import { ApiKeyList, type ApiKeyAccount, type ApiKeyItem } from "@/admin/ApiKeyList";
import { asPermissions } from "@/lib/account-permissions";
import { apiKeyAccountName } from "@/lib/api-key";
import { canonicalApiKeyPurpose } from "@/lib/api-key-purpose";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const [rows, accounts] = await Promise.all([
    prisma.apiKey.findMany({ orderBy: [{ accountId: "asc" }, { purpose: "asc" }] }),
    prisma.account.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, email: true, permission: true },
    }),
  ]);
  const admins: ApiKeyAccount[] = accounts
    .filter((account) => asPermissions(account.permission).includes("admin"))
    .map((account) => ({ id: account.id, name: apiKeyAccountName(account) }));
  const adminById = new Map(admins.map((account) => [account.id, account]));
  const items: ApiKeyItem[] = [];

  for (const row of rows) {
    const purpose = canonicalApiKeyPurpose(row.purpose);
    const storedPurpose = purpose ?? row.purpose;
    if (purpose && purpose !== row.purpose) {
      const taken = rows.some(
        (other) =>
          other.id !== row.id &&
          other.accountId === row.accountId &&
          canonicalApiKeyPurpose(other.purpose) === purpose,
      );
      if (!taken) {
        await prisma.apiKey.update({ where: { id: row.id }, data: { purpose } });
      }
    }
    const account = row.accountId ? adminById.get(row.accountId) : null;
    items.push({
      id: row.id,
      purpose: storedPurpose,
      model: row.model,
      configured: row.value.trim() !== "",
      accountId: row.accountId,
      accountName: row.accountId ? account?.name || "Unknown account" : "Shared",
    });
  }

  return <ApiKeyList items={items} accounts={admins} />;
}
