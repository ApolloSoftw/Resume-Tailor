export type ProfileBidCounts = {
  id: string;
  name: string;
  total: number;
  success: number;
  pending: number;
  failed: number;
  expired: number;
  interview: number;
};

const SERIES = [
  { key: "total", label: "Total", color: "#1c2740" },
  { key: "success", label: "Success", color: "#2f8f5b" },
  { key: "pending", label: "Pending", color: "#e87722" },
  { key: "failed", label: "Failed", color: "#c4493a" },
  { key: "expired", label: "Expired", color: "#5c6b8a" },
  { key: "interview", label: "Interview", color: "#3b6ea5" },
] as const;

export function BidStatusChart({ profiles }: { profiles: ProfileBidCounts[] }) {
  if (profiles.length === 0) {
    return <p className="mt-8 text-[#6d7b8a]">No profiles yet.</p>;
  }

  const highest = Math.max(0, ...profiles.flatMap((profile) => SERIES.map((series) => profile[series.key])));
  const { top, ticks } = axis(highest);

  return (
    <figure className="mt-8 rounded-2xl border border-[#e6dfd4] bg-white p-5">
      <figcaption className="sr-only">
        Bid status counts for each profile today: total, success, pending, failed, expired, and scheduled interview.
      </figcaption>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-[#3f4a55]">
        {SERIES.map((series) => (
          <li key={series.key} className="inline-flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ backgroundColor: series.color }} />
            {series.label}
          </li>
        ))}
      </ul>
      <div className="mt-6 overflow-x-auto">
        <div className="min-w-[36rem]" style={{ minWidth: `${profiles.length * 16}rem` }}>
          <div className="flex h-56">
            <div className="w-10 shrink-0 pt-6">
              <div className="relative h-full text-xs text-[#6d7b8a]">
                {ticks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute right-2 -translate-y-1/2 tabular-nums"
                    style={{ bottom: `${(tick / top) * 100}%` }}
                  >
                    {tick}
                  </span>
                ))}
              </div>
            </div>
            <div className="relative flex-1 pt-6">
              <div
                className="relative grid h-full"
                style={{ gridTemplateColumns: `repeat(${profiles.length}, minmax(0, 1fr))` }}
              >
                {ticks.map((tick) => (
                  <span
                    key={tick}
                    className="absolute inset-x-0 border-t border-[#f0ebe3]"
                    style={{ bottom: `${(tick / top) * 100}%` }}
                  />
                ))}
                {profiles.map((profile) => (
                  <div key={profile.id} className="relative z-10 flex items-end justify-center gap-1 px-2">
                    {SERIES.map((series) => {
                      const value = profile[series.key];
                      const height = value === 0 ? 0 : Math.max((value / top) * 100, 2);
                      return (
                        <div key={series.key} className="relative h-full w-5">
                          <span
                            className="absolute left-1/2 -translate-x-1/2 text-[11px] font-medium tabular-nums text-[#3f4a55]"
                            style={{ bottom: `calc(${height}% + 4px)` }}
                          >
                            {value}
                          </span>
                          <div
                            className="absolute bottom-0 w-full rounded-t"
                            style={{ height: `${height}%`, backgroundColor: series.color }}
                            title={`${profile.name}, ${series.label}: ${value}`}
                          />
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
          <div className="mt-3 flex">
            <div className="w-10 shrink-0" />
            <div
              className="grid flex-1"
              style={{ gridTemplateColumns: `repeat(${profiles.length}, minmax(0, 1fr))` }}
            >
              {profiles.map((profile) => (
                <p key={profile.id} className="truncate px-2 text-center text-sm font-medium" title={profile.name}>
                  {profile.name}
                </p>
              ))}
            </div>
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>Today&apos;s bid status by profile</caption>
        <thead>
          <tr>
            <th>Profile</th>
            {SERIES.map((series) => (
              <th key={series.key}>{series.label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {profiles.map((profile) => (
            <tr key={profile.id}>
              <th>{profile.name}</th>
              {SERIES.map((series) => (
                <td key={series.key}>{profile[series.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function axis(maxValue: number) {
  if (maxValue <= 4) {
    const top = Math.max(1, maxValue);
    return { top, ticks: Array.from({ length: top + 1 }, (_, index) => index) };
  }
  const rough = maxValue / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const residual = rough / magnitude;
  const nice = residual <= 1 ? 1 : residual <= 2 ? 2 : residual <= 5 ? 5 : 10;
  const step = nice * magnitude;
  const top = Math.ceil(maxValue / step) * step;
  const ticks: number[] = [];
  for (let tick = 0; tick <= top; tick += step) ticks.push(tick);
  return { top, ticks };
}
