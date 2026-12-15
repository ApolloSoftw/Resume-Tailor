import { JobCheckPage } from "@/job gather/JobCheckPage";
import type { SessionUser } from "@/lib/auth";

export function JobGatherHomePage({ user }: { user: SessionUser }) {
  return <JobCheckPage userName={user.name} />;
}
