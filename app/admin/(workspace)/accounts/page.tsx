import { AccountList } from "@/admin/AccountList";
import { asPermissions } from "@/lib/account-permissions";
import { prisma } from "@/lib/prisma";

export default async function Page() {
  const accounts = await prisma.account.findMany({
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      email: true,
      password: true,
      permission: true,
      googleConnectionId: true,
      driveFolderId: true,
      driveFolderName: true,
      googleConnection: { select: { email: true } },
    },
  });

  return (
    <AccountList
      accounts={accounts.map(({ googleConnection, permission, ...account }) => ({
        ...account,
        permission: asPermissions(permission),
        googleEmail: googleConnection?.email ?? null,
      }))}
    />
  );
}
