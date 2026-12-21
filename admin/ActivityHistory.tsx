"use client";

import { useState } from "react";

export type ActivityRow = {
  id: string;
  when: string;
  who: string;
  action: string;
  detail: string;
};

const PAGE_SIZE = 10;

export function ActivityHistory({ rows, rangeLabel }: { rows: ActivityRow[]; rangeLabel?: string }) {
  const [page, setPage] = useState(1);
  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRows = rows.slice(start, start + PAGE_SIZE);

  return (
    <section className="mt-12">
      <h2 className="font-serif text-2xl tracking-tight">History</h2>
      <p className="mt-2 text-[#6d7b8a]">
        {rangeLabel
          ? `The latest 100 events from ${rangeLabel}: sign in, find a job, bid, or schedule an interview.`
          : "The latest 100 events: sign in, find a job, bid, or schedule an interview."}
      </p>
      <div className="mt-6 overflow-x-auto rounded-2xl border border-[#e6dfd4] bg-white">
        <table className="w-full min-w-[44rem] text-left text-sm">
          <thead className="border-b border-[#e6dfd4] text-[#6d7b8a]">
            <tr>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Who</th>
              <th className="px-4 py-3 font-medium">Action</th>
              <th className="px-4 py-3 font-medium">Detail</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[#6d7b8a]" colSpan={4}>
                  No history yet.
                </td>
              </tr>
            ) : (
              pageRows.map((row) => (
                <tr key={row.id} className="border-b border-[#f3eee7] last:border-b-0">
                  <td className="px-4 py-3 whitespace-nowrap">{row.when}</td>
                  <td className="px-4 py-3">{row.who || "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{row.action}</td>
                  <td className="px-4 py-3">{row.detail || "—"}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-col gap-3 text-sm text-[#3f4a55] sm:flex-row sm:items-center sm:justify-between">
        <p>
          {rows.length === 0
            ? "0 events"
            : `${start + 1}–${start + pageRows.length} of ${rows.length}`}
        </p>
        <div className="flex items-center gap-2">
          <button
            className={pageButtonClass}
            type="button"
            disabled={currentPage <= 1}
            onClick={() => setPage(currentPage - 1)}
          >
            Previous
          </button>
          <span className="tabular-nums">
            {currentPage} / {pageCount}
          </span>
          <button
            className={pageButtonClass}
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => setPage(currentPage + 1)}
          >
            Next
          </button>
        </div>
      </div>
    </section>
  );
}

const pageButtonClass =
  "inline-flex h-8 items-center justify-center rounded-lg border border-[#e3dcd2] bg-white px-3 font-medium disabled:opacity-40";
