import { SignUpScreen } from "@/components/SignUpScreen";
import { PORTALS } from "@/lib/portals";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ portal?: string }>;
}) {
  const { portal } = await searchParams;
  const chosen = portal === "jobgather" || portal === "bid" || portal === "admin" ? PORTALS[portal] : PORTALS.admin;
  return <SignUpScreen portal={chosen} />;
}
