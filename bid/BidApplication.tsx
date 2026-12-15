"use client";

import { PORTALS } from "@/lib/portals";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

export type BidStatus = "pending" | "done" | "failed";

export type BidJob = {
  id: string;
  date: string;
  link: string;
  profileId: string;
  status: BidStatus;
  reason: string;
  resumeLink: string;
};

export type BidProfile = {
  id: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  age: number | null;
  address: string;
  linkedinUrl: string;
  workHistory: Array<{
    role: string;
    company: string;
    location: string;
    startDate: string;
    endDate: string;
  }>;
  education: Array<{
    university: string;
    degree: string;
    major: string;
    startDate: string;
    endDate: string;
  }>;
};

function formatDate(value: string) {
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return value;
  return new Date(year, month - 1, day).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function initials(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "B";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function linkedinLabel(url: string) {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {children}
    </svg>
  );
}

export function BidApplication({
  userName,
  profiles,
  jobs,
  today,
}: {
  userName: string;
  profiles: BidProfile[];
  jobs: BidJob[];
  today: string;
}) {
  const [date, setDate] = useState(today);
  const [jobIndex, setJobIndex] = useState(0);
  const [jobList, setJobList] = useState(jobs);
  const [question, setQuestion] = useState("What is your experience with Java?");
  const [answer, setAnswer] = useState(
    "I built Java and Spring Boot services at Northstar Labs, where I worked on API design, testing, and production support.",
  );
  const [menuOpen, setMenuOpen] = useState(false);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const [status, setStatus] = useState<BidStatus>("pending");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const tipTimer = useRef<number | null>(null);

  const datedJobs = jobList.filter((job) => job.date === date);
  const safeIndex = datedJobs.length === 0 ? 0 : Math.min(jobIndex, datedJobs.length - 1);
  const currentJob = datedJobs[safeIndex];
  const jobLink = currentJob?.link ?? "";
  const resumeLink = currentJob?.resumeLink?.trim() ?? "";
  const hasResume = resumeLink !== "" && resumeLink.toLowerCase() !== "none";
  const canGenerateResume = Boolean(currentJob) && currentJob.status === "pending" && !hasResume;
  const currentNumber = datedJobs.length === 0 ? 0 : safeIndex + 1;
  const matched = profiles.find((item) => item.id === currentJob?.profileId) ?? profiles[0];
  const person = matched ?? {
    id: "",
    name: "",
    email: "",
    password: "",
    phone: "",
    age: null,
    address: "",
    linkedinUrl: "",
    workHistory: [],
    education: [],
  };

  useEffect(() => {
    setStatus(currentJob?.status ?? "pending");
    setReason(currentJob?.reason ?? "");
    setSaveNote("");
  }, [currentJob?.id]);

  function showPreviousJob() {
    if (safeIndex > 0) setJobIndex(safeIndex - 1);
  }

  function showNextJob() {
    if (safeIndex < datedJobs.length - 1) setJobIndex(safeIndex + 1);
  }

  function openJobLink() {
    try {
      const url = new URL(jobLink.trim());
      if (url.protocol !== "http:" && url.protocol !== "https:") return;
      window.open(url.toString(), "_blank", "noopener,noreferrer");
    } catch {
      return;
    }
  }

  function showTip(event: MouseEvent<HTMLButtonElement>) {
    if (tipTimer.current) window.clearTimeout(tipTimer.current);
    setTip({ x: event.clientX, y: event.clientY });
    tipTimer.current = window.setTimeout(() => setTip(null), 1200);
  }

  async function copyText(value: string, event: MouseEvent<HTMLButtonElement>) {
    const text = value.trim();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showTip(event);
    } catch {
      setTip(null);
    }
  }

  async function saveResult() {
    if (!currentJob) return;
    setSaving(true);
    setSaveNote("");
    try {
      const response = await fetch(`/api/bid/results/${currentJob.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status,
          reason: status === "failed" ? reason.trim() : "",
        }),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setSaveNote(data.error || "Could not save this bid result.");
        return;
      }
      const savedReason = status === "failed" ? reason.trim() : "";
      setJobList((items) =>
        items.map((item) => (item.id === currentJob.id ? { ...item, status, reason: savedReason } : item)),
      );
      setReason(savedReason);
      setSaveNote("Saved");
    } catch {
      setSaveNote("Could not save this bid result.");
    } finally {
      setSaving(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = PORTALS.bid.loginPath;
  }

  const detailRows = [
    { label: "Full name", display: person.name, copyValue: person.name },
    { label: "Email", display: person.email, copyValue: person.email },
    { label: "Password", display: person.password ? "••••••••" : "", copyValue: person.password },
    { label: "Phone", display: person.phone, copyValue: person.phone },
    { label: "Age", display: person.age == null ? "" : String(person.age), copyValue: person.age == null ? "" : String(person.age) },
    { label: "Address", display: person.address, copyValue: person.address },
    {
      label: "LinkedIn profile",
      display: person.linkedinUrl ? linkedinLabel(person.linkedinUrl) : "",
      copyValue: person.linkedinUrl,
    },
  ];

  return (
    <div className="sans min-h-screen bg-[#f6f1e8] text-[#1c2740]">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-6 py-5">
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
            {initials(userName)}
          </button>
          {menuOpen ? (
            <button
              type="button"
              className="absolute right-0 mt-2 rounded-lg border border-[#e4ddd2] bg-white px-3 py-2 text-sm font-semibold shadow-sm"
              onClick={signOut}
            >
              Sign out
            </button>
          ) : null}
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-6 pb-12">
        <h1 className="flex items-center gap-2 text-4xl font-bold tracking-tight">
          <span aria-hidden="true" className="text-3xl">
            ←
          </span>
          Bid application
        </h1>

        <div className="grid items-end gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto]">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Date</span>
            <span className="relative flex h-11 items-center rounded-lg border border-[#e3dcd2] bg-white px-3">
              <Icon>
                <rect x="4" y="5" width="16" height="15" rx="2" />
                <path d="M8 3.5v3M16 3.5v3M4 9.5h16" />
              </Icon>
              <span className="ml-2 flex-1 text-sm">{formatDate(date)}</span>
              <span className="text-xs text-[#6d7b8a]">▾</span>
              <input
                type="date"
                value={date}
                aria-label="Date"
                className="absolute inset-0 cursor-pointer opacity-0"
                onChange={(event) => {
                  setDate(event.target.value);
                  setJobIndex(0);
                }}
              />
            </span>
          </label>

          <label className="block min-w-0">
            <span className="mb-1.5 block text-sm font-semibold">
              Job link ({currentNumber}/{datedJobs.length})
            </span>
            <span className="flex h-11 items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3">
              <Icon>
                <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2" />
                <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2" />
              </Icon>
              <input
                readOnly
                value={jobLink}
                className="min-w-0 flex-1 bg-transparent text-sm outline-none"
                aria-label="Job link"
              />
            </span>
          </label>

          <div className="flex items-center gap-2">
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-lg border border-[#e3dcd2] bg-white text-[#1c2740] disabled:opacity-40"
              aria-label="Previous job"
              disabled={safeIndex <= 0}
              onClick={showPreviousJob}
            >
              <Icon>
                <path d="M15 6 9 12l6 6" />
              </Icon>
            </button>
            <button
              type="button"
              className="grid h-11 w-11 place-items-center rounded-lg border border-[#e3dcd2] bg-white text-[#1c2740] disabled:opacity-40"
              aria-label="Next job"
              disabled={datedJobs.length === 0 || safeIndex >= datedJobs.length - 1}
              onClick={showNextJob}
            >
              <Icon>
                <path d="m9 6 6 6-6 6" />
              </Icon>
            </button>
            <button
              type="button"
              className="inline-flex h-11 items-center gap-2 rounded-lg bg-[#e87722] px-4 text-sm font-semibold text-white"
              onClick={openJobLink}
            >
              <Icon>
                <path d="M14 5h5v5" />
                <path d="M19 5 10 14" />
                <path d="M16 13.5V18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h4.5" />
              </Icon>
              Go
            </button>
          </div>
        </div>

        <section className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon>
              <circle cx="12" cy="8" r="3" />
              <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
            </Icon>
            Personal Details
          </h2>
          <div className="mt-3">
            {detailRows.map((row) => (
              <button
                key={row.label}
                type="button"
                className="flex w-full items-start justify-between gap-6 border-b border-[#f3eee7] py-2.5 text-left text-sm last:border-b-0"
                onClick={(event) => copyText(row.copyValue, event)}
              >
                <span className="font-bold">{row.label}</span>
                <span className="text-right">{row.display || "—"}</span>
              </button>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon>
              <rect x="3" y="7" width="18" height="13" rx="2" />
              <path d="M8 7V5h8v2M3 12h18" />
            </Icon>
            Work history
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#f3f0ea]">
                <tr>
                  {["Role", "Company", "Location", "Start date", "End date"].map((heading) => (
                    <th key={heading} className="px-3 py-2 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {person.workHistory.length === 0 ? (
                  <tr>
                    <td className="px-3 py-3 text-[#6d7b8a]" colSpan={5}>
                      No work history yet.
                    </td>
                  </tr>
                ) : (
                  person.workHistory.map((job, index) => (
                    <tr key={`${job.company}-${job.role}-${index}`} className="border-t border-[#f3eee7]">
                      {(
                        [
                          ["role", job.role],
                          ["company", job.company],
                          ["location", job.location],
                          ["start", job.startDate],
                          ["end", job.endDate],
                        ] as const
                      ).map(([field, value]) => {
                        const key = `work-${index}-${field}`;
                        return (
                          <td key={key} className="p-0">
                            <button
                              type="button"
                              className="w-full px-3 py-3 text-left"
                              onClick={(event) => copyText(value, event)}
                            >
                              {value || "—"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon>
              <path d="M3 9.5 12 4l9 5.5-9 5.5L3 9.5Z" />
              <path d="M7 12v4.5c0 .8 2.2 2.5 5 2.5s5-1.7 5-2.5V12" />
            </Icon>
            Education
          </h2>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="bg-[#f3f0ea]">
                <tr>
                  {["University name", "Degree", "Major", "Start date", "End date"].map((heading) => (
                    <th key={heading} className="px-3 py-2 font-semibold">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {person.education.length === 0 ? (
                  <tr>
                    <td className="px-3 py-3 text-[#6d7b8a]" colSpan={5}>
                      No education yet.
                    </td>
                  </tr>
                ) : (
                  person.education.map((school, index) => (
                    <tr key={`${school.university}-${index}`} className="border-t border-[#f3eee7]">
                      {(
                        [
                          ["university", school.university],
                          ["degree", school.degree],
                          ["major", school.major],
                          ["start", school.startDate],
                          ["end", school.endDate],
                        ] as const
                      ).map(([field, value]) => {
                        const key = `school-${index}-${field}`;
                        return (
                          <td key={key} className="p-0">
                            <button
                              type="button"
                              className="w-full px-3 py-3 text-left"
                              onClick={(event) => copyText(value, event)}
                            >
                              {value || "—"}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon>
              <path d="M7 3.5h7l5 5V20a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 5.5 20V5A1.5 1.5 0 0 1 7 3.5Z" />
              <path d="M14 3.5V9h5" />
            </Icon>
            Resume
          </h2>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="h-10 rounded-lg bg-[#e87722] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!canGenerateResume}
            >
              Generate resume
            </button>
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!hasResume}
            >
              <Icon>
                <path d="M12 4v10" />
                <path d="m8 10 4 4 4-4" />
                <path d="M5 18h14" />
              </Icon>
              Download
            </button>
          </div>
        </section>

        <section className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon>
              <path d="M6 16.5 4 20l4.2-1.2A8 8 0 1 0 6 16.5Z" />
            </Icon>
            Questions and answers
          </h2>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block min-w-0 flex-1">
              <span className="mb-1.5 block text-sm font-bold">Question</span>
              <input
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                className="h-11 w-full rounded-lg border border-[#e3dcd2] px-3 text-sm outline-none"
              />
            </label>
            <button type="button" className="h-11 rounded-lg bg-[#e87722] px-4 text-sm font-semibold text-white">
              Generate answer
            </button>
          </div>
          <label className="mt-4 block">
            <span className="mb-1.5 block text-sm font-bold">Answer</span>
            <span className="relative block">
              <textarea
                value={answer}
                onChange={(event) => setAnswer(event.target.value)}
                rows={4}
                className="w-full resize-y rounded-lg border border-[#e3dcd2] px-3 py-3 pr-10 text-sm outline-none"
              />
              <button
                type="button"
                className="absolute top-2 right-2 grid h-8 w-8 place-items-center rounded-md text-[#1c2740]"
                aria-label="Copy answer"
                onClick={(event) => copyText(answer, event)}
              >
                <Icon>
                  <rect x="8" y="8" width="11" height="11" rx="1.5" />
                  <path d="M5 15.5V5.5A1.5 1.5 0 0 1 6.5 4H15" />
                </Icon>
              </button>
            </span>
          </label>
        </section>

        <section className="flex h-14 items-center gap-3 rounded-xl border border-[#e6dfd4] bg-white px-4">
          <h2 className="flex shrink-0 items-center gap-2 text-base font-bold">
            <Icon>
              <path d="M5 12.5 9.2 17 19 7" />
            </Icon>
            Bid result
          </h2>
          <select
            value={status}
            disabled={!currentJob}
            aria-label="Status"
            className="h-9 w-32 shrink-0 rounded-lg border border-[#e3dcd2] bg-white px-2 text-sm outline-none"
            onChange={(event) => setStatus(event.target.value as BidStatus)}
          >
            <option value="pending">Pending</option>
            <option value="done">Done</option>
            <option value="failed">Failed</option>
          </select>
          {status === "failed" ? (
            <input
              type="text"
              value={reason}
              disabled={!currentJob}
              aria-label="Reason"
              placeholder="Reason"
              className="h-9 min-w-0 flex-1 rounded-lg border border-[#e3dcd2] px-3 text-sm outline-none"
              onChange={(event) => setReason(event.target.value)}
            />
          ) : null}
          <button
            type="button"
            className="h-9 shrink-0 rounded-lg bg-[#e87722] px-4 text-sm font-semibold text-white disabled:opacity-40"
            disabled={!currentJob || saving}
            onClick={saveResult}
          >
            {saving ? "Saving…" : "Save"}
          </button>
          {saveNote ? <span className="shrink-0 text-sm">{saveNote}</span> : null}
        </section>
      </main>
      {tip ? (
        <span
          role="status"
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-md bg-[#1c2740] px-2 py-1 text-xs font-semibold text-white shadow-md"
          style={{ left: tip.x, top: tip.y - 12 }}
        >
          Copied
          <span className="absolute top-full left-1/2 -translate-x-1/2 border-x-4 border-t-4 border-x-transparent border-t-[#1c2740]" />
        </span>
      ) : null}
    </div>
  );
}
