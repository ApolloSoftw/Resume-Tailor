"use client";

import { FormEvent, useMemo, useState, type ReactNode } from "react";
import { PORTALS } from "@/lib/portals";

type JobCheckResult = {
  url: string;
  title: string;
  techStack: string[];
  techSkillId?: string;
  remote: string;
  securityClearance: string;
  source?: "page" | "url";
  platform?: string;
  company?: string;
  role?: string;
  originalUrl?: string;
  platformUrl?: string;
  postedDate?: string | null;
  notice?: string;
  duplicate?: boolean;
  reviewRequired?: boolean;
  reviewReason?: string;
  employerCandidates?: Array<{ url: string; title: string; company: string; location: string }>;
};

const PLATFORM_HOSTS = [
  "linkedin.com",
  "jobright.ai",
  "indeed.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "dice.com",
  "monster.com",
  "simplyhired.com",
  "wellfound.com",
  "angel.co",
  "builtin.com",
  "remoteok.com",
  "weworkremotely.com",
];

function platformHost(value: string) {
  try {
    const host = new URL(value).hostname.replace(/^www\./, "").toLowerCase();
    return PLATFORM_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`));
  } catch {
    return false;
  }
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function StatusPill({ value }: { value: string }) {
  const positive = /remote|not required|hybrid/i.test(value);
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm ${
        positive ? "bg-neutral-100 text-neutral-800" : "bg-neutral-100 text-neutral-800"
      }`}
    >
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-neutral-400 text-[10px]">
        ✓
      </span>
      {value}
    </span>
  );
}

export function JobCheckPage({ userName }: { userName: string }) {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<JobCheckResult | null>(null);
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const [adding, setAdding] = useState(false);
  const [added, setAdded] = useState(false);
  const [sheetNote, setSheetNote] = useState("");
  const [sheetError, setSheetError] = useState("");
  const [savedJobId, setSavedJobId] = useState<string | null>(null);
  const [needsRetry, setNeedsRetry] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const [manualUrl, setManualUrl] = useState("");
  const [manualError, setManualError] = useState("");

  const avatar = useMemo(() => initials(userName), [userName]);

  async function onCheck(event?: FormEvent) {
    event?.preventDefault();
    setError("");
    setAdded(false);
    setSheetNote("");
    setSheetError("");
    setSavedJobId(null);
    setNeedsRetry(false);
    setManualUrl("");
    setManualError("");
    setChecking(true);
    setResult(null);

    try {
      const response = await fetch("/api/jobs/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      const data = (await response.json()) as JobCheckResult & { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not check this job link.");
        return;
      }
      if (data.notice && !data.duplicate) setError(data.notice);
      setResult(data);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  function chooseEmployer(next: string) {
    setManualError("");
    setResult((current) => (current ? { ...current, originalUrl: next } : current));
  }

  function onManualLink(value: string) {
    setManualUrl(value);
    const trimmed = value.trim();
    if (!trimmed) {
      setManualError("");
      setResult((current) => (current ? { ...current, originalUrl: "" } : current));
      return;
    }
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return;
      if (platformHost(trimmed)) {
        setManualError("Paste the employer application link, not the job platform link.");
        setResult((current) => (current ? { ...current, originalUrl: "" } : current));
        return;
      }
      setManualError("");
      chooseEmployer(trimmed);
    } catch {
      setManualError("");
    }
  }

  async function onAdd() {
    if (!result) return;
    setError("");
    setAdding(true);
    try {
      const response = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(result),
      });
      const data = (await response.json()) as {
        error?: string;
        sheetNote?: string;
        sheetError?: string;
        needsRetry?: boolean;
        jobUrl?: { id: string };
      };
      if (!response.ok) {
        setError(data.error || "Could not add this job.");
        return;
      }
      setAdded(true);
      setSavedJobId(data.jobUrl?.id ?? null);
      setSheetNote(data.sheetNote || "");
      setSheetError(data.sheetError || "");
      setNeedsRetry(Boolean(data.needsRetry));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setAdding(false);
    }
  }

  async function onRetry() {
    if (!savedJobId) return;
    setRetrying(true);
    setError("");
    try {
      const response = await fetch(`/api/jobs/${savedJobId}/sheets`, { method: "POST" });
      const data = (await response.json()) as {
        error?: string;
        sheetNote?: string;
        sheetError?: string;
        needsRetry?: boolean;
      };
      if (!response.ok) {
        setSheetError(data.error || "Could not retry the Google Sheet.");
        setNeedsRetry(true);
        return;
      }
      setSheetNote(data.sheetNote || "");
      setSheetError(data.sheetError || "");
      setNeedsRetry(Boolean(data.needsRetry));
    } catch {
      setSheetError("Network error. Please try again.");
      setNeedsRetry(true);
    } finally {
      setRetrying(false);
    }
  }

  async function onSignOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = PORTALS.jobgather.loginPath;
  }

  return (
    <main className="sans min-h-screen bg-neutral-50 text-neutral-900">
      <header className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-3">
        <div className="flex items-center gap-2.5">
          <span className="inline-block h-4 w-4 rotate-45 bg-neutral-800" />
          <span className="text-sm font-semibold tracking-tight">Resume Tailor</span>
        </div>
        <div className="flex items-center gap-3">
          <button
            className="text-sm text-neutral-500 hover:text-neutral-900"
            type="button"
            onClick={onSignOut}
          >
            Sign out
          </button>
          <span
            className="flex h-8 w-8 items-center justify-center rounded-full bg-neutral-200 text-xs font-semibold"
            title={userName}
          >
            {avatar}
          </span>
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-6 py-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="font-serif text-5xl tracking-tight">Job check</h1>
            <p className="mt-3 text-lg text-neutral-500">
              Check the requirements and add the job link.
            </p>
          </div>
          <JobIllustration />
        </div>

        <form
          className="mt-8 rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm"
          onSubmit={onCheck}
        >
          <label className="block text-lg font-semibold" htmlFor="job-link">
            Job link
          </label>
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-neutral-400">
                <LinkIcon />
              </span>
              <input
                id="job-link"
                className="w-full rounded-lg border border-neutral-300 bg-white py-2.5 pr-10 pl-10 outline-none focus:border-neutral-800"
                placeholder="https://jobs.example.com/senior-java-engineer"
                value={url}
                onChange={(event) => {
                  setUrl(event.target.value);
                  setAdded(false);
                  setSheetNote("");
                  setSheetError("");
                  setSavedJobId(null);
                  setNeedsRetry(false);
                  setManualUrl("");
                  setManualError("");
                  setResult(null);
                  setError("");
                }}
              />
              {url ? (
                <button
                  className="absolute inset-y-0 right-2 text-lg text-neutral-400 hover:text-neutral-700"
                  type="button"
                  aria-label="Clear job link"
                  onClick={() => {
                    setUrl("");
                    setResult(null);
                    setAdded(false);
                    setSheetNote("");
                    setSheetError("");
                    setSavedJobId(null);
                    setNeedsRetry(false);
                    setManualUrl("");
                    setManualError("");
                    setError("");
                  }}
                >
                  ×
                </button>
              ) : null}
            </div>
            <button
              className="rounded-lg bg-neutral-900 px-5 py-2.5 font-medium text-white disabled:opacity-50"
              type="submit"
              disabled={checking || !url.trim()}
            >
              {checking ? "Checking…" : "Check"}
            </button>
            <button
              className="rounded-lg border border-neutral-300 bg-white px-5 py-2.5 font-medium disabled:opacity-50"
              type="button"
              onClick={onAdd}
              disabled={!result || adding || added}
            >
              {adding ? "Adding…" : added ? "Added" : "Add"}
            </button>
          </div>

          {result?.duplicate ? (
            <p className="mt-4 rounded-lg border border-neutral-300 bg-neutral-100 px-3 py-2 text-sm text-neutral-800">
              This job is already saved. The status below is from the saved job. Add attaches it only for profiles that do not have it yet.
            </p>
          ) : null}

          {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
          {sheetNote ? <p className="mt-4 text-sm text-neutral-600">{sheetNote}</p> : null}
          {sheetError ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-sm text-red-700">{sheetError}</p>
              {needsRetry && savedJobId ? (
                <button
                  className="rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                  type="button"
                  onClick={() => void onRetry()}
                  disabled={retrying}
                >
                  {retrying ? "Retrying…" : "Retry"}
                </button>
              ) : null}
            </div>
          ) : null}

          <dl className="mt-6 divide-y divide-neutral-200 border-t border-neutral-200">
            <ResultRow icon={<LinkIcon />} label="Company application link">
              {result?.originalUrl ? (
                <a
                  className="break-all text-sm text-neutral-900 underline"
                  href={result.originalUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {result.originalUrl}
                </a>
              ) : (
                <EmptyValue />
              )}
              {result?.reviewRequired ? (
                <div className="mt-3 rounded-lg border border-neutral-300 bg-neutral-50 p-3">
                  <p className="text-sm text-neutral-700">
                    {result.reviewReason || "Choose or paste the employer application link."}
                  </p>
                  {result.employerCandidates && result.employerCandidates.length > 0 ? (
                    <fieldset className="mt-3 space-y-2">
                      <legend className="text-sm font-medium">Employer application links</legend>
                      {result.employerCandidates.map((candidate) => (
                        <label key={candidate.url} className="flex items-start gap-2 text-sm">
                          <input
                            className="mt-1"
                            type="radio"
                            name="employer-link"
                            checked={result.originalUrl === candidate.url}
                            onChange={() => chooseEmployer(candidate.url)}
                          />
                          <span className="min-w-0">
                            <span className="font-medium">
                              {candidate.title || candidate.company || "Job posting"}
                            </span>
                            {candidate.location ? (
                              <span className="text-neutral-500"> · {candidate.location}</span>
                            ) : null}
                            <span className="block break-all text-neutral-600">{candidate.url}</span>
                          </span>
                        </label>
                      ))}
                    </fieldset>
                  ) : null}
                  <label className="mt-3 block text-sm font-medium" htmlFor="manual-employer-link">
                    Paste employer application link
                  </label>
                  <input
                    id="manual-employer-link"
                    className="mt-1 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-800"
                    placeholder="https://boards.greenhouse.io/company/jobs/123"
                    value={manualUrl}
                    onChange={(event) => onManualLink(event.target.value)}
                  />
                  {manualError ? <p className="mt-2 text-sm text-red-700">{manualError}</p> : null}
                </div>
              ) : null}
            </ResultRow>
            <ResultRow icon={<StackIcon />} label="Tech stack">
              {result && result.techStack.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {result.techStack.map((item) => (
                    <span
                      key={item}
                      className="rounded-full border border-neutral-200 bg-neutral-100 px-3 py-1 text-sm text-neutral-900"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-sm text-neutral-400">
                  {result ? "None detected" : "—"}
                </span>
              )}
            </ResultRow>
            <ResultRow icon={<LaptopIcon />} label="Remote">
              {result?.remote ? <StatusPill value={result.remote} /> : <EmptyValue />}
            </ResultRow>
            <ResultRow icon={<ShieldIcon />} label="Security clearance">
              {result?.securityClearance ? (
                <StatusPill value={result.securityClearance} />
              ) : (
                <EmptyValue />
              )}
            </ResultRow>
          </dl>
        </form>
      </section>
    </main>
  );
}

function EmptyValue() {
  return <span className="text-sm text-neutral-400">—</span>;
}

function ResultRow({
  icon,
  label,
  children,
}: {
  icon: ReactNode;
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center">
      <dt className="flex w-full shrink-0 items-center gap-3 text-base font-semibold text-neutral-950 sm:w-64">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-neutral-200 bg-neutral-50 text-neutral-700">
          {icon}
        </span>
        {label}
      </dt>
      <dd className="min-w-0 text-neutral-900">{children}</dd>
    </div>
  );
}

function LinkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M10 13a5 5 0 0 0 7.07 0l2.12-2.12a5 5 0 0 0-7.07-7.07L11 5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M14 11a5 5 0 0 0-7.07 0L4.81 13.12a5 5 0 0 0 7.07 7.07L13 19"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

function StackIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M12 3 4 7.5 12 12l8-4.5L12 3Z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4 12.5 12 17l8-4.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M4 16.5 12 21l8-4.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function LaptopIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="5" y="5" width="14" height="10" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M3 19h18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ShieldIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M12 3 5 6v6c0 4.5 3 7.2 7 9 4-1.8 7-4.5 7-9V6l-7-3Z"
        stroke="currentColor"
        strokeWidth="1.6"
      />
    </svg>
  );
}

function JobIllustration() {
  return (
    <svg width="160" height="110" viewBox="0 0 160 110" fill="none" aria-hidden="true">
      <rect x="38" y="18" width="70" height="86" rx="6" fill="#fff" stroke="#d4d4d4" />
      <rect x="50" y="32" width="46" height="6" rx="3" fill="#e5e5e5" />
      <rect x="50" y="44" width="38" height="6" rx="3" fill="#e5e5e5" />
      <rect x="50" y="56" width="42" height="6" rx="3" fill="#e5e5e5" />
      <rect x="58" y="10" width="70" height="86" rx="6" fill="#fafafa" stroke="#d4d4d4" />
      <rect x="70" y="24" width="46" height="6" rx="3" fill="#e5e5e5" />
      <rect x="70" y="36" width="38" height="6" rx="3" fill="#e5e5e5" />
      <circle cx="118" cy="72" r="22" fill="#fff" stroke="#737373" strokeWidth="4" />
      <path d="M134 90 146 102" stroke="#737373" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
