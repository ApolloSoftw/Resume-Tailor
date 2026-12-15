"use client";

import { isHttpUrl } from "@/lib/resume-style";
import Link from "next/link";
import { useState, type ReactNode } from "react";

export type BidJob = {
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  prompt: string;
};

export type BidHistoryItem = {
  id: string;
  date: string;
  isoDate: string;
  company: string;
  role: string;
  status: string;
  resumeLink: string;
};

export type BidProfile = {
  id: string;
  name: string;
  city: string;
  state: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  techSkillName: string | null;
  basicPrompt: string;
  summaryPrompt: string;
  jobs: BidJob[];
  history: BidHistoryItem[];
};

const bordered =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-4 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "mt-2 w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800";

export function ProfileBid({ profile }: { profile: BidProfile }) {
  const [summaryPrompt, setSummaryPrompt] = useState(profile.summaryPrompt);
  const [jobs, setJobs] = useState(profile.jobs);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  async function save() {
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/profiles/${profile.id}/bid`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          summaryPrompt,
          workPrompts: jobs.map((job) => job.prompt),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        summaryPrompt?: string;
        workPrompts?: string[];
      };
      if (!response.ok || !data.workPrompts) {
        setError(data.error || "Could not save these prompts.");
        return;
      }
      setSummaryPrompt(data.summaryPrompt ?? "");
      setJobs((current) =>
        current.map((job, index) => ({ ...job, prompt: data.workPrompts?.[index] ?? job.prompt })),
      );
      setNotice("Saved.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/admin/profiles" className="text-sm text-neutral-500 hover:text-neutral-900">
            ← Profiles
          </Link>
          <h1 className="mt-2 font-serif text-5xl tracking-tight">{profile.name}</h1>
        </div>
        <div className="flex gap-2">
          {historyOpen ? (
            <button className={bordered} type="button" onClick={() => setHistoryOpen(false)}>
              Back
            </button>
          ) : (
            <>
              <button
                className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={saving}
                onClick={() => void save()}
              >
                {saving ? "Saving…" : "Save"}
              </button>
              <button
                className={bordered}
                type="button"
                onClick={() => {
                  setHistoryOpen(true);
                  setError("");
                  setNotice("");
                }}
              >
                Application History
              </button>
            </>
          )}
        </div>
      </div>

      <ContactLine
        city={profile.city}
        state={profile.state}
        email={profile.email}
        phone={profile.phone}
        linkedinUrl={profile.linkedinUrl}
      />

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {notice ? <p className="mt-4 text-sm text-neutral-700">{notice}</p> : null}

      {historyOpen ? (
        <History items={profile.history} />
      ) : (
        <div className="mt-8 space-y-5">
          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <h2 className="text-sm font-semibold">Basic prompt</h2>
            <p className="mt-1 text-sm text-neutral-500">
              {profile.techSkillName ?? "No tech skill assigned"}
            </p>
            <p className="mt-3 whitespace-pre-wrap text-sm text-neutral-700">
              {profile.basicPrompt || "No basic prompt for this tech skill yet."}
            </p>
          </section>

          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <label className="block text-sm font-semibold" htmlFor="summary-prompt">
              Summary
            </label>
            <textarea
              id="summary-prompt"
              className={fieldClass}
              rows={5}
              value={summaryPrompt}
              placeholder="Dedicated prompt"
              onChange={(event) => setSummaryPrompt(event.target.value)}
            />
          </section>

          <section className="rounded-2xl border border-neutral-200 bg-white p-6">
            <h2 className="text-sm font-semibold">Professional experience</h2>
            {jobs.length === 0 ? (
              <p className="mt-3 text-sm text-neutral-500">No work history yet.</p>
            ) : (
              <div className="mt-5 space-y-6">
                {jobs.map((job, index) => (
                  <div key={`${job.company}-${job.role}-${index}`} className="border-t border-neutral-100 pt-5">
                    <label className="block text-sm font-semibold" htmlFor={`job-prompt-${index}`}>
                      {jobTitle(job)}
                    </label>
                    <p className="mt-1 text-sm text-neutral-500">{jobDates(job)}</p>
                    <textarea
                      id={`job-prompt-${index}`}
                      className={fieldClass}
                      rows={4}
                      value={job.prompt}
                      placeholder="Dedicated prompt"
                      onChange={(event) =>
                        setJobs((current) =>
                          current.map((item, itemIndex) =>
                            itemIndex === index ? { ...item, prompt: event.target.value } : item,
                          ),
                        )
                      }
                    />
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </section>
  );
}

function ContactLine({
  city,
  state,
  email,
  phone,
  linkedinUrl,
}: {
  city: string;
  state: string;
  email: string;
  phone: string;
  linkedinUrl: string;
}) {
  const parts: { key: string; node: ReactNode }[] = [];
  if (city) parts.push({ key: "city", node: city });
  if (state) parts.push({ key: "state", node: state });
  if (email) parts.push({ key: "email", node: email });
  if (phone) parts.push({ key: "phone", node: phone });
  if (linkedinUrl && isHttpUrl(linkedinUrl)) {
    parts.push({
      key: "linkedin",
      node: (
        <a className="underline" href={linkedinUrl} target="_blank" rel="noreferrer">
          {linkedinUrl}
        </a>
      ),
    });
  } else if (linkedinUrl) {
    parts.push({ key: "linkedin", node: linkedinUrl });
  }

  if (parts.length === 0) return null;

  return (
    <p className="mt-6 flex flex-wrap items-center gap-x-2 text-sm text-neutral-600">
      {parts.map((part, index) => (
        <span key={part.key} className="inline-flex items-center gap-2">
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          {part.node}
        </span>
      ))}
    </p>
  );
}

function History({ items }: { items: BidHistoryItem[] }) {
  const [date, setDate] = useState("");
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const companyQuery = company.trim().toLowerCase();
  const roleQuery = role.trim().toLowerCase();
  const filtered = items.filter((item) => {
    if (date && item.isoDate !== date) return false;
    if (companyQuery && !item.company.toLowerCase().includes(companyQuery)) return false;
    if (roleQuery && !item.role.toLowerCase().includes(roleQuery)) return false;
    return true;
  });

  return (
    <div className="mt-8">
      <div className="grid gap-3 sm:grid-cols-[11rem_1fr_1fr]">
        <input
          className={searchClass}
          type="date"
          aria-label="Date"
          value={date}
          onChange={(event) => setDate(event.target.value)}
        />
        <input
          className={searchClass}
          aria-label="Company name"
          placeholder="Company name"
          value={company}
          onChange={(event) => setCompany(event.target.value)}
        />
        <input
          className={searchClass}
          aria-label="Role"
          placeholder="Role"
          value={role}
          onChange={(event) => setRole(event.target.value)}
        />
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-neutral-200 bg-white">
        <table className="w-full min-w-[40rem] text-left text-sm">
          <thead className="border-b border-neutral-200 text-neutral-500">
            <tr>
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Company</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Resume</th>
            </tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-neutral-500" colSpan={4}>
                  {items.length === 0 ? "No applications yet." : "No applications match this search."}
                </td>
              </tr>
            ) : (
              filtered.map((item) => {
                const ready = hasResume(item.resumeLink);
                return (
                  <tr key={item.id} className="border-b border-neutral-100 last:border-b-0">
                    <td className="px-4 py-3 whitespace-nowrap">{item.date}</td>
                    <td className="px-4 py-3">{item.company || "—"}</td>
                    <td className="px-4 py-3">{item.role || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {ready ? (
                          <a className={actionClass} href={item.resumeLink} target="_blank" rel="noreferrer">
                            Resume
                          </a>
                        ) : (
                          <button className={actionClass} type="button" disabled>
                            Resume
                          </button>
                        )}
                        {ready ? (
                          <a className={actionClass} href={downloadUrl(item.resumeLink)} target="_blank" rel="noreferrer">
                            Download
                          </a>
                        ) : (
                          <button className={actionClass} type="button" disabled>
                            Download
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const searchClass =
  "w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-800";

const actionClass =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-1.5 text-sm font-medium disabled:opacity-40";

function hasResume(link: string) {
  const value = link.trim();
  return value !== "" && value.toLowerCase() !== "none" && isHttpUrl(value);
}

function downloadUrl(link: string) {
  const fileId = /\/file\/d\/([^/]+)/.exec(link)?.[1] || /[?&]id=([^&]+)/.exec(link)?.[1];
  if (fileId) return `https://drive.google.com/uc?export=download&id=${fileId}`;
  return link;
}

function jobTitle(job: BidJob) {
  const role = job.role || "Role";
  const company = job.company || "Company";
  return `${role} at ${company}`;
}

function jobDates(job: BidJob) {
  const dates = [job.startDate, job.endDate].filter(Boolean).join(" – ");
  return [dates, job.location].filter(Boolean).join(" · ") || "No dates";
}
