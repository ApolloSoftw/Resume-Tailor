import { AnalyzeRange } from "@/admin/AnalyzeRange";
import { countBidStatuses } from "@/lib/bid-status";
import {
  isNewYorkDateKey,
  newYorkDateKey,
  newYorkDateKeyLabel,
  newYorkMonthStart,
  newYorkRangeBounds,
} from "@/lib/new-york-day";
import { prisma } from "@/lib/prisma";

export default async function AnalyzePage({
  searchParams,
}: {
  searchParams: Promise<{ start?: string | string[]; end?: string | string[] }>;
}) {
  const params = await searchParams;
  const today = newYorkDateKey();
  const requestedStart = firstParam(params.start);
  const requestedEnd = firstParam(params.end);
  let startKey = isNewYorkDateKey(requestedStart) ? requestedStart : newYorkMonthStart();
  let endKey = isNewYorkDateKey(requestedEnd) ? requestedEnd : today;
  if (startKey > endKey) {
    const swap = startKey;
    startKey = endKey;
    endKey = swap;
  }
  const { start, end } = newYorkRangeBounds(startKey, endKey);
  const profiles = await prisma.profile.findMany({
    where: { deletedStatus: false, enabled: true },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      jobProfiles: {
        where: { bidDate: { gte: start, lt: end } },
        select: { cost: true, bidStatus: true },
      },
    },
  });
  const rows = profiles.map((profile) => ({
    id: profile.id,
    name: profile.name,
    ...countBidStatuses(profile.jobProfiles.map((bid) => bid.bidStatus)),
    cost: roundCost(profile.jobProfiles.reduce((sum, bid) => sum + bid.cost, 0)),
  }));
  const total = {
    total: rows.reduce((sum, row) => sum + row.total, 0),
    success: rows.reduce((sum, row) => sum + row.success, 0),
    pending: rows.reduce((sum, row) => sum + row.pending, 0),
    failed: rows.reduce((sum, row) => sum + row.failed, 0),
    expired: rows.reduce((sum, row) => sum + row.expired, 0),
    interview: rows.reduce((sum, row) => sum + row.interview, 0),
    cost: roundCost(rows.reduce((sum, row) => sum + row.cost, 0)),
  };

  return (
    <section>
      <h1 className="font-serif text-5xl tracking-tight">Analyze</h1>
      <p className="mt-3 text-lg text-[#6d7b8a]">
        Cost and bid status for each enabled profile from {newYorkDateKeyLabel(startKey)} through {newYorkDateKeyLabel(endKey)}.
      </p>
      <AnalyzeRange start={startKey} end={endKey} />
      <div className="mt-6 overflow-x-auto rounded-2xl border border-[#e6dfd4] bg-white">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-[#e6dfd4] text-[#6d7b8a]">
            <tr>
              <th className="px-4 py-3 font-medium">Profile</th>
              <th className="px-4 py-3 font-medium">Total</th>
              <th className="px-4 py-3 font-medium">Success</th>
              <th className="px-4 py-3 font-medium">Pending</th>
              <th className="px-4 py-3 font-medium">Failed</th>
              <th className="px-4 py-3 font-medium">Expired</th>
              <th className="px-4 py-3 font-medium">Interview</th>
              <th className="px-4 py-3 font-medium">Cost</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[#6d7b8a]" colSpan={8}>
                  No enabled profiles yet.
                </td>
              </tr>
            ) : (
              rows.map((row) => (
                <tr key={row.id} className="border-b border-[#f3eee7]">
                  <td className="px-4 py-3">{row.name}</td>
                  <td className="px-4 py-3 tabular-nums">{row.total}</td>
                  <td className="px-4 py-3 tabular-nums">{row.success}</td>
                  <td className="px-4 py-3 tabular-nums">{row.pending}</td>
                  <td className="px-4 py-3 tabular-nums">{row.failed}</td>
                  <td className="px-4 py-3 tabular-nums">{row.expired}</td>
                  <td className="px-4 py-3 tabular-nums">{row.interview}</td>
                  <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatCost(row.cost)}</td>
                </tr>
              ))
            )}
          </tbody>
          {rows.length > 0 ? (
            <tfoot className="border-t border-[#e6dfd4] font-semibold">
              <tr>
                <td className="px-4 py-3">Total</td>
                <td className="px-4 py-3 tabular-nums">{total.total}</td>
                <td className="px-4 py-3 tabular-nums">{total.success}</td>
                <td className="px-4 py-3 tabular-nums">{total.pending}</td>
                <td className="px-4 py-3 tabular-nums">{total.failed}</td>
                <td className="px-4 py-3 tabular-nums">{total.expired}</td>
                <td className="px-4 py-3 tabular-nums">{total.interview}</td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums">{formatCost(total.cost)}</td>
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </section>
  );
}

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] ?? "" : value ?? "";
}

function roundCost(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

function formatCost(cost: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(cost);
}
