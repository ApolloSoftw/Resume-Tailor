"use client";

import { CopyIcon, HoverTip, IconAction, iconButtonClass, PencilIcon, TrashIcon } from "@/admin/icon-actions";
import { newYorkDateKey } from "@/lib/new-york-day";
import { useEffect, useMemo, useState } from "react";

export type JobUrlItem = {
  id: string;
  addedAt: string;
  platform: string;
  companyApplicationLink: string;
  company: string;
  role: string;
  platformJobUrl: string;
  stack: string;
  stackName: string;
  remote: string;
  clearanceStatus: string;
  jobPostedDate: string;
  finderName: string;
};

type SkillOption = { id: string; name: string };

type Draft = {
  company: string;
  role: string;
  platform: string;
  companyApplicationLink: string;
  jobPlatformLink: string;
  stack: string;
  remote: string;
  clearanceStatus: string;
  jobPostedDate: string;
};

const emptyDraft: Draft = {
  company: "",
  role: "",
  platform: "",
  companyApplicationLink: "",
  jobPlatformLink: "",
  stack: "",
  remote: "",
  clearanceStatus: "",
  jobPostedDate: "",
};

const PAGE_SIZE = 10;

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]";

const pageButtonClass =
  "inline-flex h-8 items-center justify-center rounded-lg border border-[#e3dcd2] bg-white px-3 font-medium disabled:opacity-40";

function draftFromJob(job: JobUrlItem): Draft {
  return {
    company: job.company,
    role: job.role,
    platform: job.platform,
    companyApplicationLink: job.companyApplicationLink,
    jobPlatformLink: job.platformJobUrl,
    stack: job.stack,
    remote: job.remote,
    clearanceStatus: job.clearanceStatus,
    jobPostedDate: job.jobPostedDate,
  };
}

function formatAdded(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("en-US", {
    timeZone: "America/New_York",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function addedDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return newYorkDateKey(date);
}

export function JobUrlList({
  jobs,
  skills,
  today,
}: {
  jobs: JobUrlItem[];
  skills: SkillOption[];
  today: string;
}) {
  const [items, setItems] = useState(jobs);
  const [query, setQuery] = useState("");
  const [date, setDate] = useState(today);
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [copiedId, setCopiedId] = useState("");
  const [deleting, setDeleting] = useState<JobUrlItem | null>(null);

  useEffect(() => {
    if (!deleting) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setDeleting(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleting]);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return items.filter((job) => {
      if (date && addedDateKey(job.addedAt) !== date) return false;
      if (!needle) return true;
      return [job.company, job.role, job.platform, job.companyApplicationLink, job.stackName, job.finderName]
        .join(" ")
        .toLowerCase()
        .includes(needle);
    });
  }, [items, query, date]);

  const pageCount = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageRows = visible.slice(start, start + PAGE_SIZE);

  function startAdd() {
    setError("");
    setEditingId(null);
    setDraft(emptyDraft);
    setAdding(true);
  }

  function startEdit(job: JobUrlItem) {
    setError("");
    setAdding(false);
    setEditingId(job.id);
    setDraft(draftFromJob(job));
  }

  function cancelForm() {
    setAdding(false);
    setEditingId(null);
    setDraft(emptyDraft);
    setError("");
  }

  async function copyLink(key: string, value: string, failure: string) {
    const text = value.trim();
    if (!text) return;
    setError("");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(key);
      window.setTimeout(() => setCopiedId((current) => (current === key ? "" : current)), 1200);
    } catch {
      setError(failure);
    }
  }

  async function save() {
    setPending(true);
    setError("");
    try {
      const response = await fetch(editingId ? `/api/admin/job-urls/${editingId}` : "/api/admin/job-urls", {
        method: editingId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = (await response.json()) as { error?: string; job?: JobUrlItem };
      if (!response.ok || !data.job) {
        setError(data.error || "Could not save this job URL.");
        return;
      }
      const saved = data.job;
      setItems((current) => {
        if (editingId) return current.map((item) => (item.id === saved.id ? saved : item));
        return [saved, ...current];
      });
      setPage(1);
      cancelForm();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  function askRemove(job: JobUrlItem) {
    setError("");
    setDeleting(job);
  }

  async function remove(job: JobUrlItem) {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/job-urls/${job.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error || "Could not delete this job URL.");
        return;
      }
      setItems((current) => current.filter((item) => item.id !== job.id));
      if (editingId === job.id) cancelForm();
      setDeleting(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const formOpen = adding || Boolean(editingId);

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-4xl tracking-tight">Job URLs</h1>
          <p className="mt-2 text-sm text-[#6d7b8a]">Only admin permission can manage saved job URLs.</p>
        </div>
        {formOpen ? null : (
          <button className={bordered} type="button" onClick={startAdd}>
            + Add
          </button>
        )}
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="flex items-center gap-2 text-sm text-[#3f4a55]">
          Date
          <input
            className={`${fieldClass} w-auto`}
            type="date"
            value={date}
            aria-label="Filter job URLs by added date"
            onChange={(event) => {
              setDate(event.target.value);
              setPage(1);
            }}
          />
        </label>
        <input
          className={`${fieldClass} max-w-md`}
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setPage(1);
          }}
          placeholder="Search company, role, seeker, or link"
          aria-label="Search job URLs"
        />
        {date && date !== today ? (
          <button
            className={bordered}
            type="button"
            onClick={() => {
              setDate(today);
              setPage(1);
            }}
          >
            Today
          </button>
        ) : null}
        {date ? (
          <button
            className={bordered}
            type="button"
            onClick={() => {
              setDate("");
              setPage(1);
            }}
          >
            All dates
          </button>
        ) : null}
      </div>

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      {formOpen ? (
        <form
          className="mt-6 grid gap-3 rounded-2xl border border-[#e6dfd4] bg-white p-5 sm:grid-cols-2"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className="text-sm">
            Company
            <input className={`${fieldClass} mt-1`} value={draft.company} onChange={(event) => setDraft({ ...draft, company: event.target.value })} />
          </label>
          <label className="text-sm">
            Role
            <input className={`${fieldClass} mt-1`} value={draft.role} onChange={(event) => setDraft({ ...draft, role: event.target.value })} />
          </label>
          <label className="text-sm sm:col-span-2">
            Company application link
            <input className={`${fieldClass} mt-1`} value={draft.companyApplicationLink} onChange={(event) => setDraft({ ...draft, companyApplicationLink: event.target.value })} />
          </label>
          <label className="text-sm sm:col-span-2">
            Job platform link
            <input className={`${fieldClass} mt-1`} value={draft.jobPlatformLink} onChange={(event) => setDraft({ ...draft, jobPlatformLink: event.target.value })} />
          </label>
          <label className="text-sm">
            Platform
            <input className={`${fieldClass} mt-1`} value={draft.platform} onChange={(event) => setDraft({ ...draft, platform: event.target.value })} />
          </label>
          <label className="text-sm">
            Tech stack
            <select className={`${fieldClass} mt-1`} value={draft.stack} onChange={(event) => setDraft({ ...draft, stack: event.target.value })}>
              <option value="">None</option>
              {skills.map((skill) => (
                <option key={skill.id} value={skill.id}>
                  {skill.name}
                </option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            Remote
            <input className={`${fieldClass} mt-1`} value={draft.remote} onChange={(event) => setDraft({ ...draft, remote: event.target.value })} />
          </label>
          <label className="text-sm">
            Clearance
            <input className={`${fieldClass} mt-1`} value={draft.clearanceStatus} onChange={(event) => setDraft({ ...draft, clearanceStatus: event.target.value })} />
          </label>
          <label className="text-sm">
            Posted date
            <input className={`${fieldClass} mt-1`} type="date" value={draft.jobPostedDate} onChange={(event) => setDraft({ ...draft, jobPostedDate: event.target.value })} />
          </label>
          <div className="flex items-end gap-2">
            <button className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60" type="submit" disabled={pending}>
              {pending ? "Saving…" : "Save"}
            </button>
            <button className={bordered} type="button" onClick={cancelForm}>
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      <div className="mt-8 overflow-x-auto rounded-2xl border border-[#e6dfd4] bg-white">
        <table className="w-full min-w-[58rem] text-left text-sm">
          <thead className="border-b border-[#e6dfd4] text-[#6d7b8a]">
            <tr>
              <th className="px-4 py-3 font-medium">Added</th>
              <th className="px-4 py-3 font-medium">Company</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Platform</th>
              <th className="px-4 py-3 font-medium">Who</th>
              <th className="px-4 py-3 font-medium">Stack</th>
              <th className="px-4 py-3 font-medium">Links</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {pageRows.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[#6d7b8a]" colSpan={8}>
                  {items.length === 0 ? "No job URLs saved yet." : "No job URLs match this search or date."}
                </td>
              </tr>
            ) : (
              pageRows.map((job) => (
                <tr key={job.id} className="border-b border-[#f3eee7] last:border-b-0">
                  <td className="px-4 py-3 whitespace-nowrap">{formatAdded(job.addedAt)}</td>
                  <td className="px-4 py-3">{job.company || "—"}</td>
                  <td className="px-4 py-3">{job.role || "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{job.platform || "—"}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{job.finderName || "—"}</td>
                  <td className="px-4 py-3">{job.stackName || "—"}</td>
                  <td className="px-4 py-3">
                    {job.companyApplicationLink || job.platformJobUrl ? (
                      <div className="flex gap-2">
                        {job.companyApplicationLink ? (
                          <HoverTip tip={copiedId === `${job.id}:application` ? "Copied" : "Copy application link"}>
                            <button
                              className={iconButtonClass}
                              type="button"
                              aria-label="Copy application link"
                              disabled={pending}
                              onClick={() => void copyLink(`${job.id}:application`, job.companyApplicationLink, "Could not copy this application link.")}
                            >
                              <CopyIcon />
                            </button>
                          </HoverTip>
                        ) : null}
                        {job.platformJobUrl ? (
                          <HoverTip tip={copiedId === `${job.id}:platform` ? "Copied" : "Copy platform link"}>
                            <button
                              className={iconButtonClass}
                              type="button"
                              aria-label="Copy platform link"
                              disabled={pending}
                              onClick={() => void copyLink(`${job.id}:platform`, job.platformJobUrl, "Could not copy this job platform link.")}
                            >
                              <CopyIcon />
                            </button>
                          </HoverTip>
                        ) : null}
                      </div>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex gap-2">
                      <IconAction tip="Edit" disabled={pending} onClick={() => startEdit(job)}>
                        <PencilIcon />
                      </IconAction>
                      <IconAction tip="Delete" disabled={pending} onClick={() => askRemove(job)}>
                        <TrashIcon />
                      </IconAction>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
      <div className="mt-3 flex flex-col gap-3 text-sm text-[#3f4a55] sm:flex-row sm:items-center sm:justify-between">
        <p>
          {visible.length === 0
            ? "0 job URLs"
            : `${start + 1}–${start + pageRows.length} of ${visible.length}`}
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
      {deleting ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
          onClick={() => {
            if (!pending) setDeleting(null);
          }}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-job-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="delete-job-title" className="text-xl font-semibold">
              Delete job URL
            </h2>
            <p className="mt-2 text-sm text-[#3f4a55]">
              Delete {[deleting.company, deleting.role].filter(Boolean).join(" — ") || "this job URL"}?
            </p>
            <div className="mt-6 flex justify-end gap-2">
              <button
                className="rounded-lg border border-[#e3dcd2] bg-white px-4 py-2 text-sm font-medium"
                type="button"
                disabled={pending}
                autoFocus
                onClick={() => setDeleting(null)}
              >
                Cancel
              </button>
              <button
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={pending}
                onClick={() => void remove(deleting)}
              >
                {pending ? "Deleting…" : "Delete"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
