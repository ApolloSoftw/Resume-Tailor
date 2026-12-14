import { LoginScreen } from "@/components/LoginScreen";
import { PORTALS } from "@/lib/portals";

export function JobGatherLoginPage() {
  return <LoginScreen portal={PORTALS.jobgather} />;
}
