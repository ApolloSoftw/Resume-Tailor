import { LoginScreen } from "@/components/LoginScreen";
import { PORTALS } from "@/lib/portals";

export function AdminLoginPage() {
  return <LoginScreen portal={PORTALS.admin} />;
}
