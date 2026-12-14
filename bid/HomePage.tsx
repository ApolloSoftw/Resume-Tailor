import { PortalHome } from "@/components/PortalHome";
import type { SessionUser } from "@/lib/auth";

export function BidHomePage({ user }: { user: SessionUser }) {
  return <PortalHome portalKey="bid" user={user} />;
}
