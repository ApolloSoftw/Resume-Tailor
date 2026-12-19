import { AdminShell } from "@/admin/AdminShell";
import { getSession } from "@/lib/auth";
import { PORTALS } from "@/lib/portals";
import { redirect } from "next/navigation";

export default async function AdminWorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const session = await getSession(PORTALS.admin.role);
  if (!session || session.role !== PORTALS.admin.role) {
    redirect(PORTALS.admin.loginPath);
  }

  return <AdminShell userName={session.name}>{children}</AdminShell>;
}
