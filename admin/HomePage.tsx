import { PortalHome } from "@/components/PortalHome";
import type { SessionUser } from "@/lib/auth";

export function AdminHomePage({ user }: { user: SessionUser }) {
  return <PortalHome portalKey="admin" user={user} />;
}
