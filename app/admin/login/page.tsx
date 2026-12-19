import { AdminLoginPage } from "@/admin/LoginPage";
import { getSession } from "@/lib/auth";
import { PORTALS } from "@/lib/portals";
import { redirect } from "next/navigation";

export default async function Page() {
  const session = await getSession(PORTALS.admin.role);
  if (session?.role === PORTALS.admin.role) {
    redirect(PORTALS.admin.homePath);
  }
  return <AdminLoginPage />;
}
