import { PortalHome } from "@/components/PortalHome";
import type { SessionUser } from "@/lib/auth";

export function JobGatherHomePage({ user }: { user: SessionUser }) {
  return <PortalHome portalKey="jobgather" user={user} />;
}
