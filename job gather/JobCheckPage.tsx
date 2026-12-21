"use client";

import { FormEvent, useMemo, useState, type ReactNode } from "react";
import { bannedCompanyMessage } from "@/lib/banned-company-text";
import { employerApplicationLink, jobAddBlockedMessage, missingJobAddFields } from "@/lib/job-gather-fields";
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
  bannedCompany?: boolean;
  duplicate?: boolean;
  reviewRequired?: boolean;
  reviewReason?: string;
  employerCandidates?: Array<{ url: string; title: string; company: string; location: string }>;
};

type SessionJob = { source: "linkedin" | "jobright"; payload: Record<string, unknown> };

function requestSignedInJob(url: string) {
  let host = "";
  try {
    host = new URL(url.trim()).hostname.replace(/^www\./, "");
  } catch {
    return Promise.resolve(null);
  }
  if (!host.endsWith("linkedin.com") && !host.endsWith("jobright.ai")) return Promise.resolve(null);
  return new Promise<SessionJob | null>((resolve) => {
    const requestId = crypto.randomUUID();
    let settled = false;
    let timer = 0;
    const finish = (job: SessionJob | null) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      window.removeEventListener("message", onMessage);
      resolve(job);
    };
    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin || event.source !== window) return;
      const data = event.data as { type?: string; requestId?: string; job?: { source?: string; payload?: unknown } | null };
      if (!data || data.requestId !== requestId) return;
      if (data.type === "apollo-signed-in-job-ack") {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => finish(null), 12000);
        return;
      }
      if (data.type !== "apollo-signed-in-job") return;
      const job = data.job;
      if (
        !job ||
        (job.source !== "linkedin" && job.source !== "jobright") ||
        !job.payload ||
        typeof job.payload !== "object" ||
        Array.isArray(job.payload)
      ) {
        finish(null);
        return;
      }
      finish({ source: job.source, payload: job.payload as Record<string, unknown> });
    };
    timer = window.setTimeout(() => finish(null), 500);
    window.addEventListener("message", onMessage);
    window.postMessage({ type: "apollo-signed-in-job-request", requestId, url }, window.location.origin);
  });
}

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
        positive ? "bg-[#f3f0ea] text-[#1c2740]" : "bg-[#f3f0ea] text-[#1c2740]"
      }`}
    >
      <span className="inline-flex h-4 w-4 items-center justify-center rounded-full border border-[#6d7b8a] text-[10px]">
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
  const [manualCompany, setManualCompany] = useState<string | null>(null);
  const [manualRole, setManualRole] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [openingSheet, setOpeningSheet] = useState(false);
  const [sheetOpenError, setSheetOpenError] = useState("");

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
    setManualCompany(null);
    setManualRole(null);
    setNotice("");
    setChecking(true);
    setResult(null);

    try {
      const sessionJob = await requestSignedInJob(url);
      const response = await fetch("/api/jobs/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          url,
          sessionSource: sessionJob?.source || "",
          sessionPayload: sessionJob?.payload || null,
        }),
      });
      const data = (await response.json()) as JobCheckResult & { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not check this job link.");
        return;
      }
      if (data.bannedCompany && data.notice) setError(data.notice);
      else if (data.notice && !data.duplicate) setError(data.notice);
      setManualCompany(missingName(data.company) ? "" : null);
      setManualRole(missingName(data.role || data.title) ? "" : null);
      setResult(data);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setChecking(false);
    }
  }

  function setManualField(field: "company" | "role", value: string) {
    if (field === "company") setManualCompany(value);
    else setManualRole(value);
    setResult((current) => {
      if (!current) return current;
      if (field === "role") return { ...current, role: value, title: value };
      return { ...current, company: value, bannedCompany: false };
    });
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
    const missing = missingJobAddFields({
      company: result.company,
      role: result.role,
      title: result.title,
      applicationLink: result.originalUrl,
    });
    if (missing.length > 0) {
      setNotice(jobAddBlockedMessage(missing));
      return;
    }
    setError("");
    setNotice("");
    setAdding(true);
    try {
      const banResponse = await fetch("/api/jobs/ban-check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ company: result.company || "" }),
      });
      const ban = (await banResponse.json()) as { bannedCompany?: boolean; notice?: string };
      if (banResponse.ok && ban.bannedCompany) {
        setNotice(ban.notice || bannedCompanyMessage(result.company || ""));
        return;
      }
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
        const message = data.error || "Could not add this job.";
        if (response.status === 400 && /not added|not obtained/i.test(message)) setNotice(message);
        else setError(message);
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

  async function openUrlSheet() {
    if (openingSheet) return;
    setOpeningSheet(true);
    setSheetOpenError("");
    const popup = window.open("about:blank", "_blank");
    try {
      const techSkillId = result?.techSkillId?.trim() ?? "";
      const query = techSkillId ? `?techSkillId=${encodeURIComponent(techSkillId)}` : "";
      const response = await fetch(`/api/jobgather/sheets${query}`);
      const data = (await response.json().catch(() => ({}))) as {
        error?: string;
        sheets?: Array<{ url?: string }>;
      };
      const urls = (data.sheets ?? []).map((sheet) => sheet.url).filter((url): url is string => Boolean(url));
      if (!response.ok || urls.length === 0) {
        popup?.close();
        setSheetOpenError(data.error || "Could not open this Google Sheet.");
        return;
      }
      if (popup) popup.location.href = urls[0];
      else window.open(urls[0], "_blank", "noopener,noreferrer");
      for (const url of urls.slice(1)) window.open(url, "_blank", "noopener,noreferrer");
    } catch {
      popup?.close();
      setSheetOpenError("Could not open this Google Sheet.");
    } finally {
      setOpeningSheet(false);
    }
  }

  async function onSignOut() {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "JOB_GATHER" }),
    });
    window.location.href = PORTALS.jobgather.loginPath;
  }

  return (
    <main className="sans min-h-screen bg-[#f6f1e8] text-[#1c2740]">
      <header className="flex items-center justify-between px-6 py-5">
        <div className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 place-items-center text-[#e87722]">
            <svg viewBox="0 0 32 32" className="h-7 w-7" aria-hidden="true">
              <path fill="currentColor" d="M16 2.5 29.5 28h-6.2L16 12.2 8.7 28H2.5L16 2.5Z" />
              <path fill="#f6f1e8" d="m16 14 4.2 9.2h-8.4L16 14Z" />
            </svg>
          </span>
          <span className="text-lg font-bold tracking-tight">Apollo Resume Tailor</span>
        </div>
        <div className="relative">
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-full border-2 border-[#f0b27a] bg-[#f8dcc4] text-sm font-bold text-[#d35400]"
            aria-expanded={menuOpen}
            aria-label={`Account menu for ${userName}`}
            onClick={() => setMenuOpen((open) => !open)}
          >
            {avatar}
          </button>
          {menuOpen ? (
            <button
              type="button"
              className="absolute right-0 mt-2 whitespace-nowrap rounded-lg border border-[#e4ddd2] bg-white px-3 py-2 text-sm font-semibold shadow-sm"
              onClick={onSignOut}
            >
              Sign out
            </button>
          ) : null}
        </div>
      </header>

      <section className="mx-auto max-w-4xl px-6 py-10">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0 flex-1">
            <h1 className="font-serif text-4xl tracking-tight">Job check</h1>
            <p className="mt-3 text-lg text-[#6d7b8a]">
              Check the requirements and add the job link.
            </p>
          </div>
          <JobIllustration />
        </div>

        <form
          className="mt-8 rounded-2xl border border-[#e6dfd4] bg-white p-6 shadow-sm"
          onSubmit={onCheck}
        >
          <div className="flex items-center justify-between gap-3">
            <label className="text-lg font-semibold" htmlFor="job-link">
              Job link
            </label>
            <button
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              type="button"
              disabled={openingSheet}
              onClick={() => void openUrlSheet()}
            >
              {openingSheet ? "Opening…" : "Google sheet"}
            </button>
          </div>
          {sheetOpenError ? <p className="mt-2 text-sm text-red-700">{sheetOpenError}</p> : null}
          <div className="mt-3 flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-[#6d7b8a]">
                <LinkIcon />
              </span>
              <input
                id="job-link"
                className="w-full rounded-lg border border-[#e3dcd2] bg-white py-2.5 pr-10 pl-10 outline-none focus:border-[#e87722]"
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
                  setNotice("");
                  setResult(null);
                  setError("");
                }}
              />
              {url ? (
                <button
                  className="absolute inset-y-0 right-2 text-lg text-[#6d7b8a] hover:text-[#1c2740]"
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
                    setNotice("");
                    setError("");
                  }}
                >
                  ×
                </button>
              ) : null}
            </div>
            <button
              className="rounded-lg bg-[#e87722] px-5 py-2.5 font-medium text-white disabled:opacity-50"
              type="submit"
              disabled={checking || !url.trim()}
            >
              {checking ? "Checking…" : "Check"}
            </button>
            <button
              className="rounded-lg border border-[#e3dcd2] bg-white px-5 py-2.5 font-medium disabled:opacity-50"
              type="button"
              onClick={onAdd}
              disabled={!result || adding || added}
            >
              {adding ? "Adding…" : added ? "Added" : "Add"}
            </button>
          </div>

          {result?.duplicate ? (
            <p className="mt-4 rounded-lg border border-[#e3dcd2] bg-[#f3f0ea] px-3 py-2 text-sm text-[#1c2740]">
              This job is already saved. The status below is from the saved job. Add attaches it only for profiles that do not have it yet.
            </p>
          ) : null}

          {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
          {sheetNote ? <p className="mt-4 text-sm text-[#3f4a55]">{sheetNote}</p> : null}
          {sheetError ? (
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <p className="text-sm text-red-700">{sheetError}</p>
              {needsRetry && savedJobId ? (
                <button
                  className="rounded-lg border border-[#e3dcd2] bg-white px-3 py-1.5 text-sm font-medium disabled:opacity-50"
                  type="button"
                  onClick={() => void onRetry()}
                  disabled={retrying}
                >
                  {retrying ? "Retrying…" : "Retry"}
                </button>
              ) : null}
            </div>
          ) : null}

          <dl className="mt-6 divide-y divide-[#e6dfd4] border-t border-[#e6dfd4]">
            <ResultRow icon={<BuildingIcon />} label="Company">
              {manualCompany !== null ? (
                <ManualInput
                  id="manual-company"
                  label="Company name"
                  placeholder="Company name"
                  value={manualCompany}
                  onChange={(value) => setManualField("company", value)}
                />
              ) : result?.company ? (
                <span className="text-sm">{result.company}</span>
              ) : (
                <EmptyValue />
              )}
            </ResultRow>
            <ResultRow icon={<RoleIcon />} label="Role">
              {manualRole !== null ? (
                <ManualInput
                  id="manual-role"
                  label="Role"
                  placeholder="Role"
                  value={manualRole}
                  onChange={(value) => setManualField("role", value)}
                />
              ) : result?.role || result?.title ? (
                <span className="text-sm">{result.role || result.title}</span>
              ) : (
                <EmptyValue />
              )}
            </ResultRow>
            <ResultRow icon={<LinkIcon />} label="Company application link">
              {employerApplicationLink(result?.originalUrl) ? (
                <a
                  className="break-all text-sm text-[#1c2740] underline"
                  href={result?.originalUrl}
                  target="_blank"
                  rel="noreferrer"
                >
                  {result?.originalUrl}
                </a>
              ) : result ? null : (
                <EmptyValue />
              )}
              {result && (result.reviewRequired || !employerApplicationLink(result.originalUrl) || manualUrl) ? (
                <div className="mt-3 rounded-lg border border-[#e3dcd2] bg-[#f6f1e8] p-3">
                  <p className="text-sm text-[#3f4a55]">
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
                              <span className="text-[#6d7b8a]"> · {candidate.location}</span>
                            ) : null}
                            <span className="block break-all text-[#3f4a55]">{candidate.url}</span>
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
                    className="mt-1 w-full rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm outline-none focus:border-[#e87722]"
                    placeholder="https://boards.greenhouse.io/company/jobs/123"
                    value={manualUrl}
                    onChange={(event) => onManualLink(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") event.preventDefault();
                    }}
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
                      className="rounded-full border border-[#e6dfd4] bg-[#f3f0ea] px-3 py-1 text-sm text-[#1c2740]"
                    >
                      {item}
                    </span>
                  ))}
                </div>
              ) : (
                <span className="text-sm text-[#6d7b8a]">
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
      {notice ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
          onClick={() => setNotice("")}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="job-not-added-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="job-not-added-title" className="text-xl font-semibold">
              Job not added
            </h2>
            <p className="mt-2 text-sm text-[#3f4a55]">{notice}</p>
            <div className="mt-6 flex justify-end">
              <button
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white"
                type="button"
                autoFocus
                onClick={() => setNotice("")}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

function missingName(value: string | undefined) {
  const text = value?.trim() ?? "";
  return !text || text === "—" || text === "Untitled job";
}

function ManualInput({
  id,
  label,
  placeholder,
  value,
  onChange,
}: {
  id: string;
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <input
      id={id}
      aria-label={label}
      className="w-full max-w-md rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm outline-none focus:border-[#e87722]"
      placeholder={placeholder}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter") event.preventDefault();
      }}
    />
  );
}

function EmptyValue() {
  return <span className="text-sm text-[#6d7b8a]">—</span>;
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
      <dt className="flex w-full shrink-0 items-center gap-3 text-base font-semibold text-[#1c2740] sm:w-64">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#e6dfd4] bg-[#f6f1e8] text-[#3f4a55]">
          {icon}
        </span>
        {label}
      </dt>
      <dd className="min-w-0 text-[#1c2740]">{children}</dd>
    </div>
  );
}

function BuildingIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M4 20h16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
      <path d="M6 20V6.5A1.5 1.5 0 0 1 7.5 5h9A1.5 1.5 0 0 1 18 6.5V20" stroke="currentColor" strokeWidth="1.8" />
      <path d="M10 9h.01M14 9h.01M10 13h.01M14 13h.01M11 20v-3h2v3" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );
}

function RoleIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3" y="7" width="18" height="13" rx="2" stroke="currentColor" strokeWidth="1.8" />
      <path d="M8 7V5.5A1.5 1.5 0 0 1 9.5 4h5A1.5 1.5 0 0 1 16 5.5V7" stroke="currentColor" strokeWidth="1.8" />
    </svg>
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
      <rect x="38" y="18" width="70" height="86" rx="6" fill="#fff" stroke="#e6dfd4" />
      <rect x="50" y="32" width="46" height="6" rx="3" fill="#f3f0ea" />
      <rect x="50" y="44" width="38" height="6" rx="3" fill="#f3f0ea" />
      <rect x="50" y="56" width="42" height="6" rx="3" fill="#f3f0ea" />
      <rect x="58" y="10" width="70" height="86" rx="6" fill="#fff" stroke="#e6dfd4" />
      <rect x="70" y="24" width="46" height="6" rx="3" fill="#f3f0ea" />
      <rect x="70" y="36" width="38" height="6" rx="3" fill="#f3f0ea" />
      <circle cx="118" cy="72" r="22" fill="#fff" stroke="#e87722" strokeWidth="4" />
      <path d="M134 90 146 102" stroke="#e87722" strokeWidth="5" strokeLinecap="round" />
    </svg>
  );
}
