"use client";

import { bannedBidMessage } from "@/lib/banned-company-text";
import { bidStatusLabel } from "@/lib/bid-status";
import { PORTALS } from "@/lib/portals";
import { chooseSaveFile, saveResponseFile } from "@/lib/save-download";
import { useEffect, useRef, useState, type MouseEvent, type ReactNode } from "react";

export type BidStatus = "pending" | "success" | "failed" | "expired" | "scheduled_interview";

export type BidJob = {
  id: string;
  date: string;
  link: string;
  profileId: string;
  status: BidStatus;
  reason: string;
  resumeLink: string;
  coverLetterLink: string;
  company: string;
  bannedCompany: boolean;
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

function openingSelection(jobs: BidJob[], today: string) {
  const open = jobs.find((job) => job.status === "pending");
  const day = open?.date ?? today;
  return { day, index: firstPendingIndex(jobs, day) };
}

function firstPendingIndex(jobs: BidJob[], day: string) {
  const dated = jobs.filter((job) => job.date === day);
  const index = dated.findIndex((job) => job.status === "pending");
  return index < 0 ? 0 : index;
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

const BID_SECTIONS = [
  ["resume", "Resume"],
  ["history", "Personal"],
  ["questions", "QA"],
] as const;

type BidSection = (typeof BID_SECTIONS)[number][0];

function bidSectionFromHash(hash: string): BidSection {
  const value = hash.startsWith("#") ? hash.slice(1) : hash;
  return BID_SECTIONS.some(([id]) => id === value) ? (value as BidSection) : "resume";
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
      {children}
    </svg>
  );
}

function SectionToggle({ open, label, onClick }: { open: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      className="grid h-9 w-9 place-items-center rounded-lg border border-[#e3dcd2] bg-white text-[#1c2740]"
      aria-expanded={open}
      aria-label={open ? `Hide ${label}` : `Show ${label}`}
      onClick={onClick}
    >
      {open ? <EyeOffIcon /> : <EyeIcon />}
    </button>
  );
}

function EyeIcon() {
  return (
    <Icon>
      <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z" />
      <circle cx="12" cy="12" r="2.5" />
    </Icon>
  );
}

function EyeOffIcon() {
  return (
    <Icon>
      <path d="M3 3 21 21" />
      <path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" />
      <path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.2 4.2" />
      <path d="M6.1 6.1C3.5 7.8 2 12 2 12s4 7 10 7a10.6 10.6 0 0 0 4.1-.8" />
    </Icon>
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
  const opening = openingSelection(jobs, today);
  const [date, setDate] = useState(opening.day);
  const [jobIndex, setJobIndex] = useState(opening.index);
  const [jobList, setJobList] = useState(jobs);
  const [question, setQuestion] = useState("");
  const [chat, setChat] = useState<Array<{ id: string; question: string; answer: string }>>([]);
  const [tab, setTab] = useState<"resume" | "history" | "questions">("resume");
  const [openSections, setOpenSections] = useState({ work: true, education: true });
  const [menuOpen, setMenuOpen] = useState(false);
  const [tip, setTip] = useState<{ x: number; y: number } | null>(null);
  const [status, setStatus] = useState<BidStatus>("pending");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveNote, setSaveNote] = useState("");
  const [generating, setGenerating] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [downloadingLetter, setDownloadingLetter] = useState(false);
  const [openingSheet, setOpeningSheet] = useState(false);
  const [sheetError, setSheetError] = useState("");
  const [generateError, setGenerateError] = useState("");
  const [answering, setAnswering] = useState(false);
  const [answerError, setAnswerError] = useState("");
  const tipTimer = useRef<number | null>(null);
  const chatEnd = useRef<HTMLDivElement | null>(null);

  const datedJobs = jobList.filter((job) => job.date === date);
  const safeIndex = datedJobs.length === 0 ? 0 : Math.min(jobIndex, datedJobs.length - 1);
  const currentJob = datedJobs[safeIndex];
  const jobLink = currentJob?.link ?? "";
  const resumeLink = currentJob?.resumeLink?.trim() ?? "";
  const coverLetterLink = currentJob?.coverLetterLink?.trim() ?? "";
  const hasResume = resumeLink !== "" && resumeLink.toLowerCase() !== "none";
  const hasCoverLetter = coverLetterLink !== "" && coverLetterLink.toLowerCase() !== "none";
  const canGenerateResume = Boolean(currentJob) && currentJob.status === "pending" && (!hasResume || !hasCoverLetter);
  const canSaveResult = Boolean(currentJob) && currentJob.status === "pending" && !currentJob.bannedCompany;
  const statusLocked = Boolean(currentJob) && (currentJob.status !== "pending" || currentJob.bannedCompany);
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
    setGenerateError("");
    setAnswerError("");
    setDownloading(false);
    setDownloadingLetter(false);
    setOpeningSheet(false);
    setSheetError("");
    setQuestion("");
    setChat([]);
    if (!currentJob?.id) return;
    const jobId = currentJob.id;
    let cancelled = false;
    void fetch(`/api/bid/results/${jobId}/answer`)
      .then(async (response) => {
        const data = (await response.json().catch(() => ({}))) as {
          answers?: Array<{ id: string; question: string; answer: string }>;
        };
        if (!cancelled && response.ok) setChat(data.answers ?? []);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [currentJob?.id]);

  useEffect(() => {
    function syncSection() {
      setTab(bidSectionFromHash(window.location.hash));
    }
    syncSection();
    window.addEventListener("hashchange", syncSection);
    return () => window.removeEventListener("hashchange", syncSection);
  }, []);

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ block: "end" });
  }, [chat, answering, tab]);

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
    if (!canSaveResult || saving) return;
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
      const data = (await response.json()) as { error?: string; date?: string };
      if (!response.ok) {
        setSaveNote(data.error || "Could not save this bid result.");
        return;
      }
      const savedReason = status === "failed" ? reason.trim() : "";
      setJobList((items) =>
        items.map((item) =>
          item.id === currentJob.id ? { ...item, status, reason: savedReason, date: data.date || item.date } : item,
        ),
      );
      setReason(savedReason);
      setSaveNote("Saved");
    } catch {
      setSaveNote("Could not save this bid result.");
    } finally {
      setSaving(false);
    }
  }

  async function generateResume() {
    if (!currentJob || generating || !canGenerateResume) return;
    setGenerating(true);
    setGenerateError("");
    try {
      const response = await fetch(`/api/bid/results/${currentJob.id}/resume`, { method: "POST" });
      const data = (await response.json()) as { error?: string; resumeLink?: string; coverLetterLink?: string };
      if (data.resumeLink || data.coverLetterLink) {
        setJobList((items) =>
          items.map((item) =>
            item.id === currentJob.id
              ? {
                  ...item,
                  resumeLink: data.resumeLink || item.resumeLink,
                  coverLetterLink: data.coverLetterLink || item.coverLetterLink,
                }
              : item,
          ),
        );
      }
      if (!response.ok || !data.resumeLink) {
        setGenerateError(data.error || "Could not generate this resume.");
        return;
      }
      if (!data.coverLetterLink) {
        setGenerateError(data.error || "Could not generate the cover letter.");
      }
    } catch {
      setGenerateError("Network error. Please try again.");
    } finally {
      setGenerating(false);
    }
  }

  async function downloadResume() {
    if (!currentJob || downloading || !hasResume) return;
    const picked = await chooseSaveFile(`${person.name}-Resume.pdf`);
    if (picked === "cancelled") return;
    setDownloading(true);
    setGenerateError("");
    try {
      const response = await fetch(`/api/bid/results/${currentJob.id}/resume/pdf`);
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setGenerateError(data.error || "Could not download this resume.");
        return;
      }
      await saveResponseFile(response, `${person.name}-Resume.pdf`, picked);
    } catch {
      setGenerateError("Could not download this resume.");
    } finally {
      setDownloading(false);
    }
  }

  async function downloadCoverLetter() {
    if (!currentJob || downloadingLetter || !hasCoverLetter) return;
    const picked = await chooseSaveFile(`${person.name}-Cover-Letter.pdf`);
    if (picked === "cancelled") return;
    setDownloadingLetter(true);
    setGenerateError("");
    try {
      const response = await fetch(`/api/bid/results/${currentJob.id}/cover-letter`);
      if (!response.ok) {
        const data = (await response.json().catch(() => ({}))) as { error?: string };
        setGenerateError(data.error || "Could not download this cover letter.");
        return;
      }
      await saveResponseFile(response, `${person.name}-Cover-Letter.pdf`, picked);
    } catch {
      setGenerateError("Could not download this cover letter.");
    } finally {
      setDownloadingLetter(false);
    }
  }

  async function openProfileSheet() {
    if (!person.id || openingSheet) return;
    setOpeningSheet(true);
    setSheetError("");
    const popup = window.open("about:blank", "_blank");
    try {
      const response = await fetch(`/api/bid/profiles/${person.id}/sheet`);
      const data = (await response.json().catch(() => ({}))) as { error?: string; url?: string };
      if (!response.ok || !data.url) {
        popup?.close();
        setSheetError(data.error || "Could not open this Google Sheet.");
        return;
      }
      if (popup) popup.location.href = data.url;
      else window.open(data.url, "_blank", "noopener,noreferrer");
    } catch {
      popup?.close();
      setSheetError("Could not open this Google Sheet.");
    } finally {
      setOpeningSheet(false);
    }
  }

  async function generateAnswer() {
    if (!currentJob || answering) return;
    const asked = question.trim();
    if (!asked) {
      setAnswerError("Enter a question.");
      return;
    }
    setAnswering(true);
    setAnswerError("");
    try {
      const response = await fetch(`/api/bid/results/${currentJob.id}/answer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: asked }),
      });
      const data = (await response.json()) as {
        error?: string;
        answers?: Array<{ id: string; question: string; answer: string }>;
      };
      if (!response.ok || !data.answers?.length) {
        setAnswerError(data.error || "Could not generate an answer.");
        return;
      }
      setChat((current) => [...current, ...data.answers!]);
      setQuestion("");
    } catch {
      setAnswerError("Network error. Please try again.");
    } finally {
      setAnswering(false);
    }
  }

  async function signOut() {
    await fetch("/api/auth/logout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ role: "BID" }),
    });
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
              className="absolute right-0 mt-2 whitespace-nowrap rounded-lg border border-[#e4ddd2] bg-white px-3 py-2 text-sm font-semibold shadow-sm"
              onClick={signOut}
            >
              Sign out
            </button>
          ) : null}
        </div>
      </header>

      <main className="mx-auto flex max-w-5xl flex-col gap-4 px-6 pb-12">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="flex items-center gap-2 text-3xl font-bold tracking-tight">
            <span aria-hidden="true" className="text-2xl">
              ←
            </span>
            Bid application
          </h1>
          <div className="flex flex-col items-end gap-2">
            <button
              type="button"
              className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!person.id || openingSheet}
              onClick={() => void openProfileSheet()}
            >
              <Icon>
                <path d="M14 5h5v5" />
                <path d="M19 5 10 14" />
                <path d="M16 13.5V18a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1h4.5" />
              </Icon>
              {openingSheet ? "Opening…" : "Google sheet"}
            </button>
            {sheetError ? <p className="text-sm text-red-700">{sheetError}</p> : null}
          </div>
        </div>

        <div className="grid items-end gap-4 md:grid-cols-[220px_minmax(0,1fr)_auto]">
          <label className="block">
            <span className="mb-1.5 block text-sm font-semibold">Date</span>
            <input
              type="date"
              value={date}
              aria-label="Date"
              className="h-11 w-full rounded-lg border border-[#e3dcd2] bg-white px-3 text-sm outline-none focus:border-[#e87722]"
              onChange={(event) => {
                const next = event.target.value;
                if (!next) return;
                setDate(next);
                setJobIndex(firstPendingIndex(jobList, next));
              }}
            />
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

        <nav className="flex flex-wrap gap-1 border-b border-[#e6dfd4]" aria-label="Bid sections">
          {BID_SECTIONS.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={tab === id ? "page" : undefined}
              className={`-mb-px border-b-2 px-3 py-2 text-sm font-semibold no-underline ${
                tab === id ? "border-[#e87722] text-[#1c2740]" : "border-transparent text-[#6d7b8a]"
              }`}
            >
              {label}
            </a>
          ))}
        </nav>

        {tab === "resume" ? (
        <div id="resume" className="flex flex-col gap-4">
        <section className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Icon>
                <circle cx="12" cy="8" r="3" />
                <path d="M5.5 19.5a6.5 6.5 0 0 1 13 0" />
              </Icon>
              Personal Details
            </h2>
          </div>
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
        </div>
        ) : null}

        {tab === "history" ? (
        <div id="history" className="flex flex-col gap-4">
        <section className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Icon>
                <rect x="3" y="7" width="18" height="13" rx="2" />
                <path d="M8 7V5h8v2M3 12h18" />
              </Icon>
              Work history
            </h2>
            <SectionToggle
              open={openSections.work}
              label="work history"
              onClick={() => setOpenSections((current) => ({ ...current, work: !current.work }))}
            />
          </div>
          {openSections.work ? <div className="mt-4 overflow-x-auto">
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
          </div> : null}
        </section>

        <section className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              <Icon>
                <path d="M3 9.5 12 4l9 5.5-9 5.5L3 9.5Z" />
                <path d="M7 12v4.5c0 .8 2.2 2.5 5 2.5s5-1.7 5-2.5V12" />
              </Icon>
              Education
            </h2>
            <SectionToggle
              open={openSections.education}
              label="education"
              onClick={() => setOpenSections((current) => ({ ...current, education: !current.education }))}
            />
          </div>
          {openSections.education ? <div className="mt-4 overflow-x-auto">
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
          </div> : null}
        </section>
        </div>
        ) : null}

        {tab === "resume" ? (
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon>
              <path d="M7 3.5h7l5 5V20a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 5.5 20V5A1.5 1.5 0 0 1 7 3.5Z" />
              <path d="M14 3.5V9h5" />
            </Icon>
            Resume
          </h2>
          <div className="flex flex-col items-end gap-2">
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                className="h-10 rounded-lg bg-[#e87722] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
                disabled={!canGenerateResume || generating}
                onClick={() => void generateResume()}
              >
                {generating ? "Generating…" : "Generate"}
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                disabled={!hasResume || downloading}
                onClick={() => void downloadResume()}
              >
                <Icon>
                  <path d="M12 4v10" />
                  <path d="m8 10 4 4 4-4" />
                  <path d="M5 18h14" />
                </Icon>
                {downloading ? "Downloading…" : "Resume"}
              </button>
              <button
                type="button"
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-4 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-40"
                disabled={!hasCoverLetter || downloadingLetter}
                onClick={() => void downloadCoverLetter()}
              >
                <Icon>
                  <path d="M12 4v10" />
                  <path d="m8 10 4 4 4-4" />
                  <path d="M5 18h14" />
                </Icon>
                {downloadingLetter ? "Downloading…" : "Cover letter"}
              </button>
            </div>
            {generateError ? <p className="text-sm text-red-700">{generateError}</p> : null}
          </div>
        </section>
        ) : null}

        {tab === "questions" ? (
        <section id="questions" className="rounded-xl border border-[#e6dfd4] bg-white px-5 py-4">
          <h2 className="flex items-center gap-2 text-lg font-bold">
            <Icon>
              <path d="M6 16.5 4 20l4.2-1.2A8 8 0 1 0 6 16.5Z" />
            </Icon>
            QA
          </h2>
          <div className="mt-4 flex max-h-[28rem] flex-col gap-3 overflow-y-auto rounded-lg bg-[#f6f1e8] p-3">
            {chat.length === 0 && !answering ? (
              <p className="text-sm text-[#6d7b8a]">Paste one or more questions, then send them.</p>
            ) : null}
            {chat.map((item) => (
              <div key={item.id} className="flex flex-col gap-2">
                <p className="ml-auto max-w-[90%] whitespace-pre-wrap rounded-2xl bg-[#e87722] px-3 py-2 text-sm text-white">
                  {item.question}
                </p>
                <div className="relative max-w-[90%] rounded-2xl bg-white px-3 py-2 pr-10 text-sm whitespace-pre-wrap">
                  {item.answer}
                  <button
                    type="button"
                    className="absolute top-2 right-2 grid h-7 w-7 place-items-center rounded-md text-[#1c2740]"
                    aria-label="Copy answer"
                    onClick={(event) => copyText(item.answer, event)}
                  >
                    <Icon>
                      <rect x="8" y="8" width="11" height="11" rx="1.5" />
                      <path d="M5 15.5V5.5A1.5 1.5 0 0 1 6.5 4H15" />
                    </Icon>
                  </button>
                </div>
              </div>
            ))}
            {answering ? <p className="text-sm text-[#6d7b8a]">Answering…</p> : null}
            <div ref={chatEnd} />
          </div>
          {answerError ? <p className="mt-3 text-sm text-red-700">{answerError}</p> : null}
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="block min-w-0 flex-1">
              <span className="mb-1.5 block text-sm font-bold">Questions</span>
              <textarea
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                rows={4}
                placeholder="Paste one question per line"
                className="w-full resize-y rounded-lg border border-[#e3dcd2] px-3 py-3 text-sm outline-none"
              />
            </label>
            <button
              type="button"
              className="h-11 rounded-lg bg-[#e87722] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
              disabled={!currentJob || answering}
              onClick={() => void generateAnswer()}
            >
              {answering ? "Sending…" : "Send"}
            </button>
          </div>
        </section>
        ) : null}

        {tab === "resume" ? (
        <section className="flex min-h-14 flex-wrap items-center gap-3 rounded-xl border border-[#e6dfd4] bg-white px-4 py-3">
          <h2 className="flex shrink-0 items-center gap-2 text-base font-bold">
            <Icon>
              <path d="M5 12.5 9.2 17 19 7" />
            </Icon>
            Bid result
          </h2>
          {statusLocked ? (
            <p className="text-sm font-semibold text-[#1c2740]" aria-label="Status">
              {bidStatusLabel(currentJob.status)}
            </p>
          ) : (
            <select
              value={status}
              disabled={!currentJob}
              aria-label="Status"
              className="h-9 w-52 shrink-0 rounded-lg border border-[#e3dcd2] bg-white px-2 text-sm text-[#1c2740] outline-none"
              onChange={(event) => setStatus(event.target.value as BidStatus)}
            >
              <option value="pending">Pending</option>
              <option value="success">Success</option>
              <option value="failed">Failed</option>
              <option value="expired">Expired</option>
            </select>
          )}
          {(statusLocked ? currentJob?.status : status) === "failed" ? (
            statusLocked ? (
              <p className="min-w-0 flex-1 text-sm text-[#1c2740]" aria-label="Reason">
                {currentJob?.reason || "—"}
              </p>
            ) : (
              <input
                type="text"
                value={reason}
                disabled={!currentJob}
                aria-label="Reason"
                placeholder="Reason"
                className="h-9 min-w-0 flex-1 rounded-lg border border-[#e3dcd2] px-3 text-sm outline-none"
                onChange={(event) => setReason(event.target.value)}
              />
            )
          ) : null}
          <button
            type="button"
            className="h-9 shrink-0 rounded-lg bg-[#e87722] px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!canSaveResult || saving}
            onClick={saveResult}
          >
            {saving ? "Saving…" : "Save"}
          </button>
          {saveNote ? <span className="shrink-0 text-sm">{saveNote}</span> : null}
          {currentJob?.bannedCompany ? (
            <p className="w-full text-sm text-red-700">{bannedBidMessage(currentJob.company)}</p>
          ) : null}
        </section>
        ) : null}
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
