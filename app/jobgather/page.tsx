import { JobGatherHomePage } from "@/job gather/HomePage";
import { getSession } from "@/lib/auth";
import { PORTALS } from "@/lib/portals";
import { redirect } from "next/navigation";

export default async function Page() {
  const session = await getSession(PORTALS.jobgather.role);
  if (!session || session.role !== PORTALS.jobgather.role) {
    redirect(PORTALS.jobgather.loginPath);
  }
  return <JobGatherHomePage user={session} />;
}
