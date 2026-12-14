import { AdminHomePage } from "@/admin/HomePage";
import { getSession } from "@/lib/auth";
import { PORTALS } from "@/lib/portals";
import { redirect } from "next/navigation";

export default async function Page() {
  const session = await getSession();
  if (!session || session.role !== PORTALS.admin.role) {
    redirect(PORTALS.admin.loginPath);
  }
  return <AdminHomePage user={session} />;
}
