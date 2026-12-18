import { BidApplication, type BidJob, type BidProfile } from "@/bid/BidApplication";
import type { SessionUser } from "@/lib/auth";
import { loadBidWorkspace } from "@/lib/bid-workspace";

export async function BidHomePage({ user }: { user: SessionUser }) {
  const workspace = await loadBidWorkspace(user);
  return (
    <BidApplication
      userName={workspace.userName}
      profiles={workspace.profiles as BidProfile[]}
      jobs={workspace.jobs as BidJob[]}
      today={workspace.today}
    />
  );
}
