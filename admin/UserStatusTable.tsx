export type UserStatusRow = {
  id: string;
  name: string;
  roles: string;
  profiles: string;
  gathered: number;
  total: number;
  success: number;
  pending: number;
  failed: number;
  expired: number;
  interview: number;
  cost: number;
};

export function UserStatusTable({ rows }: { rows: UserStatusRow[] }) {
  return (
    <section className="mt-10">
      <h2 className="font-serif text-2xl tracking-tight">Job gather and bid users</h2>
      <p className="mt-2 text-[#6d7b8a]">
        Jobs gathered by each user, and the bid status of the profiles they hold, for the selected dates. Admin permission is not shown.
      </p>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-[#e6dfd4] bg-white">
        <table className="w-full min-w-[62rem] text-left text-sm">
          <thead className="border-b border-[#e6dfd4] text-[#6d7b8a]">
            <tr>
              <th className="px-4 py-3 font-medium">User</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Profiles</th>
              <th className="px-4 py-3 font-medium">Jobs gathered</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Pending</th>
              <th className="px-4 py-3 font-medium">Success</th>
              <th className="px-4 py-3 font-medium">Failed</th>
              <th className="px-4 py-3 font-medium">Expired</th>
              <th className="px-4 py-3 font-medium">Interview</th>
              <th className="px-4 py-3 font-medium">Cost</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[#6d7b8a]" colSpan={11}>
                  No job gather or bid users yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-[#f3eee7] last:border-b-0">
                  <td className="px-4 py-3 font-medium">{row.name}</td>
                  <td className="px-4 py-3">{row.roles}</td>
                  <td className="px-4 py-3">{row.profiles}</td>
                  <td className="px-4 py-3 tabular-nums">{row.gathered}</td>
                  <td className="px-4 py-3 tabular-nums">{row.total}</td>
                  <td className="px-4 py-3 tabular-nums">{row.pending}</td>
                  <td className="px-4 py-3 tabular-nums">{row.success}</td>
                  <td className="px-4 py-3 tabular-nums">{row.failed}</td>
                  <td className="px-4 py-3 tabular-nums">{row.expired}</td>
                  <td className="px-4 py-3 tabular-nums">{row.interview}</td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatCost(row.cost)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}

function formatCost(cost: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(cost);
}
