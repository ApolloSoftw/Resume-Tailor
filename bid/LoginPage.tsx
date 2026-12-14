import { LoginScreen } from "@/components/LoginScreen";
import { PORTALS } from "@/lib/portals";

export function BidLoginPage() {
  return <LoginScreen portal={PORTALS.bid} />;
}
