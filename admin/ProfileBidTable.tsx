import type { ProfileBidCounts } from "@/admin/BidStatusChart";

export function ProfileBidTable({ profiles }: { profiles: ProfileBidCounts[] }) {
  const total = profiles.reduce(
    (sum, profile) => ({
      total: sum.total + profile.total,
      success: sum.success + profile.success,
      pending: sum.pending + profile.pending,
      failed: sum.failed + profile.failed,
      expired: sum.expired + profile.expired,
      interview: sum.interview + profile.interview,
    }),
    { total: 0, success: 0, pending: 0, failed: 0, expired: 0, interview: 0 },
  );

  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl tracking-tight">Bid status by profile</h2>
      <p className="mt-2 text-[#6d7b8a]">
        Bid status for applications in the selected dates, counted once per profile.
      </p>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-[#e6dfd4] bg-white">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-[#e6dfd4] text-[#6d7b8a]">
            <tr>
              <th className="px-4 py-3 font-medium">Profile</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Pending</th>
              <th className="px-4 py-3 font-medium">Success</th>
              <th className="px-4 py-3 font-medium">Failed</th>
              <th className="px-4 py-3 font-medium">Expired</th>
              <th className="px-4 py-3 font-medium">Interview</th>
            </tr>
          </thead>
          <tbody>
            {profiles.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[#6d7b8a]" colSpan={7}>
                  No profiles yet.
                </td>
              </tr>
            ) : (
              <>
                {profiles.map((profile) => (
                  <tr key={profile.id} className="border-b border-[#f3eee7] last:border-b-0">
                    <td className="px-4 py-3 font-medium">{profile.name}</td>
                    <td className="px-4 py-3 tabular-nums">{profile.total}</td>
                    <td className="px-4 py-3 tabular-nums">{profile.pending}</td>
                    <td className="px-4 py-3 tabular-nums">{profile.success}</td>
                    <td className="px-4 py-3 tabular-nums">{profile.failed}</td>
                    <td className="px-4 py-3 tabular-nums">{profile.expired}</td>
                    <td className="px-4 py-3 tabular-nums">{profile.interview}</td>
                  </tr>
                ))}
                <tr className="border-t border-[#e6dfd4] font-medium">
                  <td className="px-4 py-3">All profiles</td>
                  <td className="px-4 py-3 tabular-nums">{total.total}</td>
                  <td className="px-4 py-3 tabular-nums">{total.pending}</td>
                  <td className="px-4 py-3 tabular-nums">{total.success}</td>
                  <td className="px-4 py-3 tabular-nums">{total.failed}</td>
                  <td className="px-4 py-3 tabular-nums">{total.expired}</td>
                  <td className="px-4 py-3 tabular-nums">{total.interview}</td>
                </tr>
              </>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
