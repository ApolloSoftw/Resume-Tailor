"use client";

import { useRouter } from "next/navigation";

export function AnalyzeRange({
  start,
  end,
  path = "/admin/analyze",
}: {
  start: string;
  end: string;
  path?: string;
}) {
  const router = useRouter();

  function show(nextStart: string, nextEnd: string) {
    if (!nextStart || !nextEnd) return;
    const params = new URLSearchParams({ start: nextStart, end: nextEnd });
    router.push(`${path}?${params.toString()}`);
  }

  return (
    <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-3">
      <label className="flex items-center gap-3 text-sm font-semibold">
        Start date
        <input
          type="date"
          aria-label="Start date"
          value={start}
          onChange={(event) => show(event.target.value, end)}
          className="h-11 rounded-lg border border-[#e3dcd2] bg-white px-3 text-sm font-normal"
        />
      </label>
      <label className="flex items-center gap-3 text-sm font-semibold">
        End date
        <input
          type="date"
          aria-label="End date"
          value={end}
          onChange={(event) => show(start, event.target.value)}
          className="h-11 rounded-lg border border-[#e3dcd2] bg-white px-3 text-sm font-normal"
        />
      </label>
    </div>
  );
}
