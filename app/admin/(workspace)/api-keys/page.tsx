import { ApiKeyList, type ApiKeyItem } from "@/admin/ApiKeyList";
import { canonicalApiKeyPurpose } from "@/lib/api-key-purpose";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const rows = await prisma.apiKey.findMany({ orderBy: { purpose: "asc" } });
  const items: ApiKeyItem[] = [];

  for (const row of rows) {
    const purpose = canonicalApiKeyPurpose(row.purpose);
    const storedPurpose = purpose ?? row.purpose;
    if (purpose && purpose !== row.purpose) {
      const taken = rows.some(
        (other) => other.id !== row.id && canonicalApiKeyPurpose(other.purpose) === purpose,
      );
      if (!taken) {
        await prisma.apiKey.update({ where: { id: row.id }, data: { purpose } });
      }
    }
    items.push({
      id: row.id,
      purpose: storedPurpose,
      model: row.model,
      configured: row.value.trim() !== "",
    });
  }

  return <ApiKeyList items={items} />;
}
