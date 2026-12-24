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
  seekedDate: string;
  seekedIsoDate: string;
  submittedDate: string;
  submittedIsoDate: string;
  company: string;
  role: string;
  jobLink: string;
  status: string;
  resumeLink: string;
  coverLetterLink: string;
  resumePdfLink: string;
  cost: number;
};

export type StyleProfileUse = {
  id: string;
  name: string;
  enabled: boolean;
};

export type ResumeStyleOption = {
  id: string;
  name: string;
  hasFile: boolean;
  updatedAt: string;
  profiles: StyleProfileUse[];
};

export type BidProfile = {
  id: string;
  name: string;
  city: string;
  state: string;
  zipcode: string;
  email: string;
  phone: string;
  linkedinUrl: string;
  resumeStyleId: string | null;
  resumeStyleName: string | null;
  coverLetterStyleId: string | null;
  coverLetterStyleName: string | null;
  summaryPrompt: string;
  includeSummary: boolean;
  techSkillPrompt: string;
  includeTechSkills: boolean;
  pendingSeekLimit: number | null;
  pendingCount: number;
  jobs: BidJob[];
  history: BidHistoryItem[];
};

const bordered =
  "inline-flex items-center justify-center rounded-lg border border-[#e3dcd2] bg-white px-4 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "mt-2 w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]";

const STYLE_PAGE_SIZE = 6;

function stylePageFor(styles: ResumeStyleOption[], styleId: string | null) {
  const index = styles.findIndex((style) => style.id === styleId);
  if (index < 0) return 1;
  return Math.floor(index / STYLE_PAGE_SIZE) + 1;
}

export function ProfileBid({
  profile,
  styles,
  coverLetterStyles,
  today,
}: {
  profile: BidProfile;
  styles: ResumeStyleOption[];
  coverLetterStyles: ResumeStyleOption[];
  today: string;
}) {
  const [summaryPrompt, setSummaryPrompt] = useState(profile.summaryPrompt);
  const [includeSummary, setIncludeSummary] = useState(profile.includeSummary);
  const [techSkillPrompt, setTechSkillPrompt] = useState(profile.techSkillPrompt);
  const [includeTechSkills, setIncludeTechSkills] = useState(profile.includeTechSkills);
  const [jobs, setJobs] = useState(profile.jobs);
  const [historyOpen, setHistoryOpen] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [styleOpen, setStyleOpen] = useState(false);
  const [stylePage, setStylePage] = useState(1);
  const [styleId, setStyleId] = useState(profile.resumeStyleId);
  const [selectedStyleId, setSelectedStyleId] = useState(profile.resumeStyleId);
  const [styleName, setStyleName] = useState(profile.resumeStyleName);
  const [styleError, setStyleError] = useState("");
  const [savingStyle, setSavingStyle] = useState(false);
  const [coverStyleOpen, setCoverStyleOpen] = useState(false);
  const [coverStylePage, setCoverStylePage] = useState(1);
  const [coverStyleId, setCoverStyleId] = useState(profile.coverLetterStyleId);
  const [selectedCoverStyleId, setSelectedCoverStyleId] = useState(profile.coverLetterStyleId);
  const [coverStyleName, setCoverStyleName] = useState(profile.coverLetterStyleName);
  const [coverStyleError, setCoverStyleError] = useState("");
  const [savingCoverStyle, setSavingCoverStyle] = useState(false);
  const [pendingSeekLimit, setPendingSeekLimit] = useState(profile.pendingSeekLimit);
  const [limitInput, setLimitInput] = useState(
    profile.pendingSeekLimit == null ? "" : String(profile.pendingSeekLimit),
  );
  const [pendingCount, setPendingCount] = useState(profile.pendingCount);
  const [savingLimit, setSavingLimit] = useState(false);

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
          includeSummary,
          techSkillPrompt,
          includeTechSkills,
          workPrompts: jobs.map((job) => job.prompt),
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        summaryPrompt?: string;
        includeSummary?: boolean;
        techSkillPrompt?: string;
        includeTechSkills?: boolean;
        workPrompts?: string[];
      };
      if (!response.ok || !data.workPrompts) {
        setError(data.error || "Could not save these prompts.");
        return;
      }
      setSummaryPrompt(data.summaryPrompt ?? "");
      setIncludeSummary(data.includeSummary ?? includeSummary);
      setTechSkillPrompt(data.techSkillPrompt ?? "");
      setIncludeTechSkills(data.includeTechSkills ?? includeTechSkills);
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

  function openStylePicker() {
    setSelectedStyleId(styleId);
    setStylePage(stylePageFor(styles, styleId));
    setStyleError("");
    setStyleOpen(true);
  }

  async function saveStyle() {
    if (!selectedStyleId) return;
    setSavingStyle(true);
    setStyleError("");
    try {
      const response = await fetch(`/api/admin/profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeStyleId: selectedStyleId }),
      });
      const data = (await response.json()) as {
        error?: string;
        resumeStyleId?: string | null;
        resumeStyleName?: string | null;
      };
      if (!response.ok) {
        setStyleError(data.error || "Could not save this resume style.");
        return;
      }
      setStyleId(data.resumeStyleId ?? null);
      setSelectedStyleId(data.resumeStyleId ?? null);
      setStyleName(data.resumeStyleName ?? null);
      setStyleOpen(false);
    } catch {
      setStyleError("Network error. Please try again.");
    } finally {
      setSavingStyle(false);
    }
  }

  function openCoverStylePicker() {
    setSelectedCoverStyleId(coverStyleId);
    setCoverStylePage(stylePageFor(coverLetterStyles, coverStyleId));
    setCoverStyleError("");
    setCoverStyleOpen(true);
  }

  async function saveCoverStyle() {
    if (!selectedCoverStyleId) return;
    setSavingCoverStyle(true);
    setCoverStyleError("");
    try {
      const response = await fetch(`/api/admin/profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ coverLetterStyleId: selectedCoverStyleId }),
      });
      const data = (await response.json()) as {
        error?: string;
        coverLetterStyleId?: string | null;
        coverLetterStyleName?: string | null;
      };
      if (!response.ok) {
        setCoverStyleError(data.error || "Could not save this cover letter style.");
        return;
      }
      setCoverStyleId(data.coverLetterStyleId ?? null);
      setSelectedCoverStyleId(data.coverLetterStyleId ?? null);
      setCoverStyleName(data.coverLetterStyleName ?? null);
      setCoverStyleOpen(false);
    } catch {
      setCoverStyleError("Network error. Please try again.");
    } finally {
      setSavingCoverStyle(false);
    }
  }

  async function saveLimit() {
    const trimmed = limitInput.trim();
    let nextLimit: number | null = null;
    if (trimmed) {
      if (!/^\d+$/.test(trimmed)) {
        setError("Enter a whole number of 0 or more for the pending job limit.");
        setNotice("");
        return;
      }
      nextLimit = Number(trimmed);
    }
    setSavingLimit(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/profiles/${profile.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pendingSeekLimit: nextLimit }),
      });
      const data = (await response.json()) as { error?: string; pendingSeekLimit?: number | null };
      if (!response.ok) {
        setError(data.error || "Could not save the pending job limit.");
        return;
      }
      const saved = data.pendingSeekLimit ?? null;
      setPendingSeekLimit(saved);
      setLimitInput(saved == null ? "" : String(saved));
      setNotice("Pending job limit saved.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSavingLimit(false);
    }
  }

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/admin/profiles" className="text-sm text-[#6d7b8a] hover:text-[#1c2740]">
            ← Profiles
          </Link>
          <h1 className="mt-2 font-serif text-4xl tracking-tight">{profile.name}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {historyOpen ? (
            <>
              <HoverTip tip="Choose a resume style">
                <button className={bordered} type="button" onClick={openStylePicker}>
                  {styleName ? `Resume style: ${styleName}` : "Resume style"}
                </button>
              </HoverTip>
              <HoverTip tip="Choose a cover letter style">
                <button className={bordered} type="button" onClick={openCoverStylePicker}>
                  {coverStyleName ? `Cover letter style: ${coverStyleName}` : "Cover letter style"}
                </button>
              </HoverTip>
              <HoverTip tip="Dedicated prompts">
                <button className={bordered} type="button" onClick={() => setHistoryOpen(false)}>
                  Prompt
                </button>
              </HoverTip>
            </>
          ) : (
            <>
              <HoverTip tip="Save prompts">
                <button
                  className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                  type="button"
                  disabled={saving}
                  onClick={() => void save()}
                >
                  {saving ? "Saving…" : "Save"}
                </button>
              </HoverTip>
              <HoverTip tip="Application history">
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
              </HoverTip>
            </>
          )}
        </div>
      </div>

      <ContactLine
        city={profile.city}
        state={profile.state}
        zipcode={profile.zipcode}
        email={profile.email}
        phone={profile.phone}
        linkedinUrl={profile.linkedinUrl}
      />

      {historyOpen ? (
        <div className="mt-6 flex flex-nowrap items-center gap-3 overflow-x-auto">
          <p className="shrink-0 text-sm font-medium whitespace-nowrap">
            Pending jobs: {pendingCount}
            {pendingSeekLimit != null ? ` / ${pendingSeekLimit}` : ""}
          </p>
          <p className="shrink-0 text-sm whitespace-nowrap text-[#3f4a55]">
            Pending job limit: {pendingSeekLimit == null ? "No limit" : pendingSeekLimit}
          </p>
          <label className="sr-only" htmlFor="pending-seek-limit">
            Pending job limit
          </label>
          <input
            id="pending-seek-limit"
            className="w-28 shrink-0 rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]"
            inputMode="numeric"
            placeholder="No limit"
            value={limitInput}
            onChange={(event) => setLimitInput(event.target.value)}
          />
          <button
            className={`${bordered} shrink-0`}
            type="button"
            disabled={savingLimit}
            onClick={() => void saveLimit()}
          >
            {savingLimit ? "Saving…" : "Save limit"}
          </button>
        </div>
      ) : null}

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {notice ? <p className="mt-4 text-sm text-[#3f4a55]">{notice}</p> : null}

      {historyOpen ? (
        <History
          items={profile.history}
          today={today}
          onLeftPending={() => setPendingCount((current) => Math.max(0, current - 1))}
        />
      ) : (
        <div className="mt-8 space-y-5">
          <section className="rounded-2xl border border-[#e6dfd4] bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <label className="block text-sm font-semibold" htmlFor="summary-prompt">
                  Summary
                </label>
                <p className="mt-1 text-sm text-[#6d7b8a]">
                  {includeSummary ? "Included in the resume." : "Left out of the resume."}
                </p>
              </div>
              <IncludeSwitch
                checked={includeSummary}
                label="Summary"
                onChange={setIncludeSummary}
              />
            </div>
            <textarea
              id="summary-prompt"
              className={fieldClass}
              rows={5}
              value={summaryPrompt}
              placeholder="Dedicated prompt"
              onChange={(event) => setSummaryPrompt(event.target.value)}
            />
          </section>

          <section className="rounded-2xl border border-[#e6dfd4] bg-white p-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <label className="block text-sm font-semibold" htmlFor="tech-skill-keywords">
                  Technical skills
                </label>
                <p className="mt-1 text-sm text-[#6d7b8a]">
                  {includeTechSkills
                    ? "Dedicated prompt for the keywords in the resume's technical skills section."
                    : "Left out of the resume."}
                </p>
              </div>
              <IncludeSwitch
                checked={includeTechSkills}
                label="Technical skills"
                onChange={setIncludeTechSkills}
              />
            </div>
            <textarea
              id="tech-skill-keywords"
              className={fieldClass}
              rows={5}
              value={techSkillPrompt}
              placeholder="Dedicated prompt"
              onChange={(event) => setTechSkillPrompt(event.target.value)}
            />
          </section>

          <section className="rounded-2xl border border-[#e6dfd4] bg-white p-6">
            <h2 className="text-sm font-semibold">Professional experience</h2>
            {jobs.length === 0 ? (
              <p className="mt-3 text-sm text-[#6d7b8a]">No work history yet.</p>
            ) : (
              <div className="mt-5 space-y-6">
                {jobs.map((job, index) => (
                  <div key={`${job.company}-${job.role}-${index}`} className="border-t border-[#f3eee7] pt-5">
                    <label className="block text-sm font-semibold" htmlFor={`job-prompt-${index}`}>
                      {jobTitle(job)}
                    </label>
                    <p className="mt-1 text-sm text-[#6d7b8a]">{jobDates(job)}</p>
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
      {styleOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
          onClick={() => setStyleOpen(false)}
        >
          <div
            className="max-h-[calc(100vh-2rem)] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resume-style-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="resume-style-title" className="text-xl font-semibold">
              Resume style
            </h2>
            <p className="mt-1 text-sm text-[#6d7b8a]">{profile.name}</p>
            <div className="mt-5 grid gap-5 md:grid-cols-[16rem_minmax(0,1fr)]">
              <StyleNameList
                styles={styles}
                empty="No resume styles yet."
                name="resume-style"
                selectedId={selectedStyleId}
                page={stylePage}
                label="Resume style pages"
                onSelect={setSelectedStyleId}
                onPage={setStylePage}
              />
              <StylePreview
                key={selectedStyleId ?? "none"}
                style={styles.find((style) => style.id === selectedStyleId) ?? null}
                previewBase="/api/admin/resume-styles"
              />
            </div>
            <StyleProfiles
              style={styles.find((style) => style.id === selectedStyleId) ?? null}
            />
            {styleError ? <p className="mt-3 text-sm text-red-700">{styleError}</p> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button className={bordered} type="button" onClick={() => setStyleOpen(false)}>
                Cancel
              </button>
              <button
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={!selectedStyleId || savingStyle}
                onClick={() => void saveStyle()}
              >
                {savingStyle ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {coverStyleOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
          onClick={() => setCoverStyleOpen(false)}
        >
          <div
            className="max-h-[calc(100vh-2rem)] w-full max-w-4xl overflow-y-auto rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="cover-letter-style-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="cover-letter-style-title" className="text-xl font-semibold">
              Cover letter style
            </h2>
            <p className="mt-1 text-sm text-[#6d7b8a]">{profile.name}</p>
            <div className="mt-5 grid gap-5 md:grid-cols-[16rem_minmax(0,1fr)]">
              <StyleNameList
                styles={coverLetterStyles}
                empty="No cover letter styles yet."
                name="cover-letter-style"
                selectedId={selectedCoverStyleId}
                page={coverStylePage}
                label="Cover letter style pages"
                onSelect={setSelectedCoverStyleId}
                onPage={setCoverStylePage}
              />
              <StylePreview
                key={selectedCoverStyleId ?? "none"}
                style={coverLetterStyles.find((style) => style.id === selectedCoverStyleId) ?? null}
                previewBase="/api/admin/cover-letter-styles"
              />
            </div>
            <StyleProfiles
              style={coverLetterStyles.find((style) => style.id === selectedCoverStyleId) ?? null}
            />
            {coverStyleError ? <p className="mt-3 text-sm text-red-700">{coverStyleError}</p> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button className={bordered} type="button" onClick={() => setCoverStyleOpen(false)}>
                Cancel
              </button>
              <button
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={!selectedCoverStyleId || savingCoverStyle}
                onClick={() => void saveCoverStyle()}
              >
                {savingCoverStyle ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function StyleNameList({
  styles,
  empty,
  name,
  selectedId,
  page,
  label,
  onSelect,
  onPage,
}: {
  styles: ResumeStyleOption[];
  empty: string;
  name: string;
  selectedId: string | null;
  page: number;
  label: string;
  onSelect: (id: string) => void;
  onPage: (page: number) => void;
}) {
  const pageCount = Math.max(1, Math.ceil(styles.length / STYLE_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * STYLE_PAGE_SIZE;
  const pageItems = styles.slice(start, start + STYLE_PAGE_SIZE);

  return (
    <div>
      <div className="space-y-2">
        {styles.length === 0 ? (
          <p className="text-sm text-[#6d7b8a]">{empty}</p>
        ) : (
          pageItems.map((style) => (
            <label
              key={style.id}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm ${
                selectedId === style.id ? "border-[#e87722]" : "border-[#e3dcd2]"
              }`}
            >
              <input
                type="radio"
                name={name}
                checked={selectedId === style.id}
                onChange={() => onSelect(style.id)}
              />
              {style.name}
            </label>
          ))
        )}
      </div>
      {styles.length > 0 ? (
        <div className="mt-3 flex flex-col gap-2 text-sm text-[#3f4a55]" aria-label={label}>
          <p>
            {start + 1}–{start + pageItems.length} of {styles.length}
          </p>
          <div className="flex items-center gap-2">
            <button
              className={pageButtonClass}
              type="button"
              disabled={currentPage <= 1}
              onClick={() => onPage(currentPage - 1)}
            >
              Previous
            </button>
            <span>
              {currentPage} / {pageCount}
            </span>
            <button
              className={pageButtonClass}
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => onPage(currentPage + 1)}
            >
              Next
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StyleProfiles({ style }: { style: ResumeStyleOption | null }) {
  if (!style) return null;
  return (
    <div className="mt-5 rounded-xl border border-[#e6dfd4] px-4 py-3">
      <p className="text-sm font-medium">Profiles using {style.name}</p>
      {style.profiles.length === 0 ? (
        <p className="mt-2 text-sm text-[#6d7b8a]">No profiles use this style.</p>
      ) : (
        <ul className="mt-2 space-y-1">
          {style.profiles.map((profile) => (
            <li key={profile.id} className="flex items-center justify-between gap-3 text-sm">
              <span>{profile.name}</span>
              <span className={profile.enabled ? "text-[#1c2740]" : "text-[#6d7b8a]"}>
                {profile.enabled ? "Enabled" : "Disabled"}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function StylePreview({ style, previewBase }: { style: ResumeStyleOption | null; previewBase: string }) {
  const [failed, setFailed] = useState(false);
  const src =
    style?.hasFile
      ? `${previewBase}/${style.id}/preview?v=${encodeURIComponent(style.updatedAt)}`
      : "";

  return (
    <div
      className={`h-[300px] overflow-x-hidden overflow-y-auto rounded-xl border border-[#e6dfd4] bg-[#f3f0ea] ${
        !src || failed ? "flex items-center justify-center" : ""
      }`}
    >
      {!style ? (
        <p className="px-4 text-center text-sm text-[#6d7b8a]">Select a style to preview.</p>
      ) : !src || failed ? (
        <p className="px-4 text-center text-sm text-[#6d7b8a]">
          {src ? "Could not show this PDF." : "No preview"}
        </p>
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={src}
          src={src}
          alt=""
          className="block w-full"
          onError={() => setFailed(true)}
        />
      )}
    </div>
  );
}

function IncludeSwitch({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      className="inline-flex shrink-0 items-center gap-2 text-sm font-medium"
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={`${label} ${checked ? "enabled" : "disabled"}`}
      onClick={() => onChange(!checked)}
    >
      <span className={`relative h-6 w-11 rounded-full ${checked ? "bg-[#e87722]" : "bg-[#e3dcd2]"}`}>
        <span
          className={`absolute top-0.5 h-5 w-5 rounded-full bg-white transition-transform ${
            checked ? "left-5" : "left-0.5"
          }`}
        />
      </span>
      <span className="w-16 text-left">{checked ? "Enabled" : "Disabled"}</span>
    </button>
  );
}

function ContactLine({
  city,
  state,
  zipcode,
  email,
  phone,
  linkedinUrl,
}: {
  city: string;
  state: string;
  zipcode: string;
  email: string;
  phone: string;
  linkedinUrl: string;
}) {
  const parts: { key: string; node: ReactNode }[] = [];
  if (city) parts.push({ key: "city", node: city });
  if (state) parts.push({ key: "state", node: state });
  if (zipcode) parts.push({ key: "zipcode", node: zipcode });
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
    <p className="mt-6 flex flex-wrap items-center gap-x-2 text-sm text-[#3f4a55]">
      {parts.map((part, index) => (
        <span key={part.key} className="inline-flex items-center gap-2">
          {index > 0 ? <span aria-hidden="true">·</span> : null}
          {part.node}
        </span>
      ))}
    </p>
  );
}

const PAGE_SIZE = 10;

function History({
  items,
  today,
  onLeftPending,
}: {
  items: BidHistoryItem[];
  today: string;
  onLeftPending: () => void;
}) {
  const [rows, setRows] = useState(items);
  const [schedulingId, setSchedulingId] = useState("");
  const [copiedKey, setCopiedKey] = useState("");
  const [downloadError, setDownloadError] = useState("");
  const [preview, setPreview] = useState<{ title: string; text: string } | null>(null);
  const [previewingId, setPreviewingId] = useState("");
  const [date, setDate] = useState(today);
  const [company, setCompany] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const companyQuery = company.trim().toLowerCase();
  const roleQuery = role.trim().toLowerCase();
  const textSearch = Boolean(companyQuery || roleQuery);
  const filtered = rows.filter((item) => {
    if (!textSearch && date && item.seekedIsoDate !== date) return false;
    if (companyQuery && !item.company.toLowerCase().includes(companyQuery)) return false;
    if (roleQuery && !item.role.toLowerCase().includes(roleQuery)) return false;
    if (status && item.status !== status) return false;
    return true;
  });
  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;

  async function previewDocument(item: BidHistoryItem, kind: "resume" | "cover-letter") {
    const ready = kind === "resume" ? hasResume(item.resumeLink) : hasResume(item.coverLetterLink);
    if (!ready || previewingId) return;
    setPreviewingId(`${item.id}:${kind}`);
    setDownloadError("");
    try {
      const response = await fetch(`/api/admin/bids/${item.id}/${kind}/preview`);
      const data = (await response.json()) as { error?: string; text?: string; company?: string; role?: string };
      if (!response.ok || !data.text) {
        setDownloadError(data.error || (kind === "resume" ? "Could not preview this resume." : "Could not preview this cover letter."));
        return;
      }
      const subject = [data.role || item.role, data.company || item.company].filter(Boolean).join(" at ");
      const label = kind === "resume" ? "Resume" : "Cover letter";
      setPreview({ title: subject ? `${label} · ${subject}` : label, text: data.text });
    } catch {
      setDownloadError(kind === "resume" ? "Could not preview this resume." : "Could not preview this cover letter.");
    } finally {
      setPreviewingId("");
    }
  }

  async function scheduleInterview(item: BidHistoryItem) {
    if (item.status === "scheduled_interview" && item.resumePdfLink.trim().startsWith("http")) return;
    setSchedulingId(item.id);
    setDownloadError("");
    try {
      const response = await fetch(`/api/admin/bids/${item.id}/interview`, { method: "POST" });
      const data = (await response.json()) as { error?: string; resumePdfLink?: string };
      if (!response.ok || !data.resumePdfLink) {
        setDownloadError(data.error || "Could not schedule this interview.");
        return;
      }
      setRows((current) =>
        current.map((row) =>
          row.id === item.id
            ? { ...row, status: "scheduled_interview", resumePdfLink: data.resumePdfLink ?? "" }
            : row,
        ),
      );
      if (item.status === "pending") onLeftPending();
    } catch {
      setDownloadError("Could not schedule this interview.");
    } finally {
      setSchedulingId("");
    }
  }

  async function copyText(key: string, value: string, failure: string) {
    const text = value.trim();
    if (!text) return;
    setDownloadError("");
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((current) => (current === key ? "" : current)), 1200);
    } catch {
      setDownloadError(failure);
    }
  }
  const pageItems = filtered.slice(start, start + PAGE_SIZE);

  function changeDate(value: string) {
    setDate(value);
    setPage(1);
  }

  function showAllDates() {
    setDate("");
    setPage(1);
  }

  function changeCompany(value: string) {
    setCompany(value);
    setPage(1);
  }

  function changeRole(value: string) {
    setRole(value);
    setPage(1);
  }

  function changeStatus(value: string) {
    setStatus(value);
    setPage(1);
  }

  return (
    <div className="mt-8">
      <div className="grid gap-3 sm:grid-cols-[11rem_auto_1fr_1fr_10rem]">
        <input
          className={searchClass}
          type="date"
          aria-label="Date"
          value={date}
          onChange={(event) => changeDate(event.target.value)}
        />
        <button
          className={`${bordered} shrink-0`}
          type="button"
          disabled={!date}
          onClick={showAllDates}
        >
          All dates
        </button>
        <input
          className={searchClass}
          aria-label="Company name"
          placeholder="Company name"
          value={company}
          onChange={(event) => changeCompany(event.target.value)}
        />
        <input
          className={searchClass}
          aria-label="Role"
          placeholder="Role"
          value={role}
          onChange={(event) => changeRole(event.target.value)}
        />
        <select
          className={searchClass}
          aria-label="Status"
          value={status}
          onChange={(event) => changeStatus(event.target.value)}
        >
          <option value="">Status</option>
          <option value="pending">Pending</option>
          <option value="success">Success</option>
          <option value="failed">Failed</option>
          <option value="expired">Expired</option>
          <option value="scheduled_interview">Scheduled interview</option>
        </select>
      </div>
      <div className="mt-4 overflow-x-auto rounded-2xl border border-[#e6dfd4] bg-white">
        <table className="w-full min-w-[52rem] text-left text-sm">
          <thead className="border-b border-[#e6dfd4] text-[#6d7b8a]">
            <tr>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Seeked date</th>
              <th className="px-4 py-3 font-medium whitespace-nowrap">Submitted date</th>
              <th className="px-4 py-3 font-medium">Company</th>
              <th className="px-4 py-3 font-medium">Role</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Cost</th>
              <th className="px-4 py-3 font-medium">Preview</th>
              <th className="px-4 py-3 font-medium">Interview</th>
            </tr>
          </thead>
          <tbody>
            {pageItems.length === 0 ? (
              <tr>
                <td className="px-4 py-6 text-[#6d7b8a]" colSpan={8}>
                  {rows.length === 0 ? "No applications yet." : "No applications match this search."}
                </td>
              </tr>
            ) : (
              pageItems.map((item) => {
                const ready = hasResume(item.resumeLink);
                const letterReady = hasResume(item.coverLetterLink);
                const scheduled = item.status === "scheduled_interview";
                const pdfLink = item.resumePdfLink.trim();
                const canCopy = pdfLink.startsWith("http");
                const scheduling = schedulingId === item.id;
                return (
                  <tr key={item.id} className="border-b border-[#f3eee7] last:border-b-0">
                    <td className="px-4 py-3 whitespace-nowrap">{item.seekedDate}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{item.submittedDate || "—"}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <span>{item.company || "—"}</span>
                        <HoverTip tip={copiedKey === `${item.id}:job` ? "Copied" : item.jobLink ? "Copy job link" : "No job link"}>
                          <button
                            className={iconButtonClass}
                            type="button"
                            disabled={!item.jobLink}
                            aria-label="Copy job link"
                            onClick={() => void copyText(`${item.id}:job`, item.jobLink, "Could not copy this job link.")}
                          >
                            <LinkIcon />
                          </button>
                        </HoverTip>
                      </div>
                    </td>
                    <td className="px-4 py-3">{item.role || "—"}</td>
                    <td className="px-4 py-3">{statusLabel(item.status)}</td>
                    <td className="px-4 py-3 whitespace-nowrap">{formatCost(item.cost)}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <HoverTip tip={ready ? (previewingId === `${item.id}:resume` ? "Loading resume" : "Preview resume") : "No tailored resume yet"}>
                          <button
                            className={iconButtonClass}
                            type="button"
                            disabled={!ready || Boolean(previewingId)}
                            aria-label="Preview resume"
                            onClick={() => void previewDocument(item, "resume")}
                          >
                            <ResumePreviewIcon />
                          </button>
                        </HoverTip>
                        <HoverTip tip={letterReady ? (previewingId === `${item.id}:cover-letter` ? "Loading cover letter" : "Preview cover letter") : "No tailored cover letter yet"}>
                          <button
                            className={iconButtonClass}
                            type="button"
                            disabled={!letterReady || Boolean(previewingId)}
                            aria-label="Preview cover letter"
                            onClick={() => void previewDocument(item, "cover-letter")}
                          >
                            <CoverLetterPreviewIcon />
                          </button>
                        </HoverTip>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <HoverTip
                          tip={
                            scheduling
                              ? "Scheduling interview"
                              : scheduled
                                ? "Interview scheduled"
                                : ready
                                  ? "Schedule interview"
                                  : "Generate a resume before scheduling the interview"
                          }
                        >
                          <button
                            className={
                              scheduled
                                ? "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e87722] bg-[#e87722] text-white disabled:pointer-events-none disabled:opacity-60"
                                : `${iconButtonClass} disabled:pointer-events-none`
                            }
                            type="button"
                            disabled={!ready || scheduling || (scheduled && canCopy)}
                            aria-label="Schedule interview"
                            onClick={() => void scheduleInterview(item)}
                          >
                            <InterviewIcon />
                          </button>
                        </HoverTip>
                        <HoverTip tip={copiedKey === `${item.id}:resume` ? "Copied" : canCopy ? "Copy resume link" : "Schedule the interview to copy the resume link"}>
                          <button
                            className={iconButtonClass}
                            type="button"
                            disabled={!canCopy}
                            aria-label="Copy resume link"
                            onClick={() => void copyText(`${item.id}:resume`, item.resumePdfLink, "Could not copy this resume link.")}
                          >
                            <CopyIcon />
                          </button>
                        </HoverTip>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      {downloadError ? <p className="mt-3 text-sm text-red-700">{downloadError}</p> : null}
      {preview ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
          onClick={() => setPreview(null)}
        >
          <div
            className="flex max-h-[85vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="resume-preview-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="resume-preview-title" className="text-xl font-semibold">
              {preview.title}
            </h2>
            <pre className="mt-4 overflow-auto whitespace-pre-wrap rounded-lg bg-[#f6f1e8] p-4 text-sm text-[#1c2740]">
              {preview.text}
            </pre>
            <div className="mt-4 flex justify-end">
              <button
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white"
                type="button"
                onClick={() => setPreview(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      ) : null}
      <div className="mt-3 flex flex-col gap-3 text-sm text-[#3f4a55] sm:flex-row sm:items-center sm:justify-between">
        <p>
          {filtered.length === 0
            ? "0 applications"
            : `${start + 1}–${start + pageItems.length} of ${filtered.length}`}
        </p>
        <div className="flex items-center gap-2">
          <HoverTip tip="Previous page">
            <button
              className={pageButtonClass}
              type="button"
              disabled={currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              Previous
            </button>
          </HoverTip>
          {pageNumbers(pageCount, currentPage).map((number) => (
            <HoverTip key={number} tip={`Page ${number}`}>
              <button
                className={number === currentPage ? pageCurrentClass : pageButtonClass}
                type="button"
                aria-current={number === currentPage ? "page" : undefined}
                onClick={() => setPage(number)}
              >
                {number}
              </button>
            </HoverTip>
          ))}
          <HoverTip tip="Next page">
            <button
              className={pageButtonClass}
              type="button"
              disabled={currentPage >= pageCount}
              onClick={() => setPage(currentPage + 1)}
            >
              Next
            </button>
          </HoverTip>
        </div>
      </div>
    </div>
  );
}

function pageNumbers(pageCount: number, currentPage: number) {
  const start = Math.max(1, Math.min(currentPage - 2, pageCount - 4));
  const end = Math.min(pageCount, start + 4);
  const numbers: number[] = [];
  for (let number = Math.max(1, end - 4); number <= end; number += 1) numbers.push(number);
  return numbers;
}

const searchClass =
  "w-full rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm outline-none focus:border-[#e87722]";

const iconButtonClass =
  "inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#e3dcd2] bg-white text-[#3f4a55] disabled:pointer-events-none disabled:opacity-40";

const pageButtonClass =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-[#e3dcd2] bg-white px-2 font-medium disabled:opacity-40";

const pageCurrentClass =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-lg border border-[#e87722] bg-[#e87722] px-2 font-medium text-white";

function HoverTip({ tip, children }: { tip: string; children: ReactNode }) {
  const [tipPos, setTipPos] = useState<{ left: number; top: number } | null>(null);

  return (
    <span
      className="relative inline-flex"
      onMouseEnter={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        setTipPos({ left: rect.left + rect.width / 2, top: rect.top - 8 });
      }}
      onMouseLeave={() => setTipPos(null)}
    >
      {children}
      {tipPos ? (
        <span
          role="tooltip"
          className="pointer-events-none fixed z-50 -translate-x-1/2 -translate-y-full rounded-md bg-[#1c2740] px-2 py-1 text-xs font-medium whitespace-nowrap text-white shadow-md"
          style={{ left: tipPos.left, top: tipPos.top }}
        >
          {tip}
        </span>
      ) : null}
    </span>
  );
}

function InterviewIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="4" y="5" width="16" height="15" rx="2" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 3.5V7M16 3.5V7M4 10h16" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="m9 15 2 2 4-4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function LinkIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M10 13a5 5 0 0 0 7.5.5l2-2a5 5 0 0 0-7-7l-1.2 1.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M14 11a5 5 0 0 0-7.5-.5l-2 2a5 5 0 0 0 7 7l1.2-1.2" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function ResumePreviewIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M7 3.5h7l4 4V20a1.5 1.5 0 0 1-1.5 1.5h-9.5A1.5 1.5 0 0 1 5.5 20V5A1.5 1.5 0 0 1 7 3.5Z" stroke="currentColor" strokeWidth="1.6" />
      <path d="M14 3.5V8h4.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      <path d="M8.5 12h7M8.5 15.5h5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function CoverLetterPreviewIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="3.5" y="6" width="17" height="12.5" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="m4.5 7.5 7.5 5.5 7.5-5.5" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

function CopyIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="8" y="8" width="11" height="11" rx="1.5" stroke="currentColor" strokeWidth="1.6" />
      <path d="M5 15.5V5.5A1.5 1.5 0 0 1 6.5 4H15" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function statusLabel(status: string) {
  if (status === "scheduled_interview") return "Scheduled interview";
  if (status === "success") return "Success";
  if (status === "pending") return "Pending";
  if (status === "failed") return "Failed";
  if (status === "expired") return "Expired";
  return status || "—";
}

function formatCost(cost: number) {
  if (!Number.isFinite(cost) || cost <= 0) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(cost);
}

function hasResume(link: string) {
  const value = link.trim();
  return value !== "" && value.toLowerCase() !== "none" && (value.startsWith("/") || isHttpUrl(value));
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
