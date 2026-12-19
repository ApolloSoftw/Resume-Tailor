import { BidLoginPage } from "@/bid/LoginPage";
import { getSession } from "@/lib/auth";
import { PORTALS } from "@/lib/portals";
import { redirect } from "next/navigation";

export default async function Page() {
  const session = await getSession(PORTALS.bid.role);
  if (session?.role === PORTALS.bid.role) {
    redirect(PORTALS.bid.homePath);
  }
  return <BidLoginPage />;
}
