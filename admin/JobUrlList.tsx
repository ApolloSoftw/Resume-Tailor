"use client";

import { IconAction, PencilIcon, TrashIcon } from "@/admin/icon-actions";
import { useMemo, useState } from "react";

export type JobUrlItem = {
  id: string;
  addedAt: string;
  platform: string;
  companyApplicationLink: string;
  company: string;
  role: string;
  jobPlatformLink: string;
  stack: string;
  stackName: string;
  remote: string;
  clearanceStatus: string;
  jobPostedDate: string;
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

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]";

function draftFromJob(job: JobUrlItem): Draft {
  return {
    company: job.company,
    role: job.role,
    platform: job.platform,
    companyApplicationLink: job.companyApplicationLink,
    jobPlatformLink: job.jobPlatformLink,
    stack: job.stack,
    remote: job.remote,
    clearanceStatus: job.clearanceStatus,
    jobPostedDate: job.jobPostedDate,
  };
}

export function JobUrlList({
  jobs,
  skills,
}: {
  jobs: JobUrlItem[];
  skills: SkillOption[];
}) {
  const [items, setItems] = useState(jobs);
  const [query, setQuery] = useState("");
  const [adding, setAdding] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return items;
    return items.filter((job) =>
      [job.company, job.role, job.platform, job.companyApplicationLink, job.jobPlatformLink, job.stackName]
        .join(" ")
        .toLowerCase()
        .includes(needle),
    );
  }, [items, query]);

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
      cancelForm();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function remove(job: JobUrlItem) {
    const label = [job.company, job.role].filter(Boolean).join(" — ") || "this job URL";
    if (!window.confirm(`Delete ${label}?`)) return;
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
          <h1 className="font-serif text-5xl tracking-tight">Job URLs</h1>
          <p className="mt-2 text-sm text-[#6d7b8a]">Only admin permission can manage saved job URLs.</p>
        </div>
        {formOpen ? null : (
          <button className={bordered} type="button" onClick={startAdd}>
            + Add
          </button>
        )}
      </div>

      <div className="mt-6">
        <input
          className={`${fieldClass} max-w-md`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search company, role, or link"
          aria-label="Search job URLs"
        />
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

      <ul className="mt-8 space-y-3">
        {visible.map((job) => (
          <li key={job.id} className="rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
              <div className="min-w-0">
                <p className="font-medium">{job.role || "Untitled role"}</p>
                <p className="mt-1 text-sm text-[#6d7b8a]">
                  {[job.company || "Unknown company", job.platform, job.stackName].filter(Boolean).join(" · ")}
                </p>
                {job.companyApplicationLink ? (
                  <a className="mt-2 block truncate text-sm text-[#d35400]" href={job.companyApplicationLink} target="_blank" rel="noreferrer">
                    {job.companyApplicationLink}
                  </a>
                ) : null}
                {job.jobPlatformLink ? (
                  <p className="mt-1 truncate text-sm text-[#6d7b8a]">{job.jobPlatformLink}</p>
                ) : null}
              </div>
              <div className="flex gap-2">
                <IconAction tip="Edit" disabled={pending} onClick={() => startEdit(job)}>
                  <PencilIcon />
                </IconAction>
                <IconAction tip="Delete" disabled={pending} onClick={() => void remove(job)}>
                  <TrashIcon />
                </IconAction>
              </div>
            </div>
          </li>
        ))}
      </ul>
      {visible.length === 0 ? <p className="mt-8 text-sm text-[#6d7b8a]">No job URLs match this search.</p> : null}
    </section>
  );
}
