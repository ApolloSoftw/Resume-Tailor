"use client";

import { IconAction, PencilIcon, TrashIcon } from "@/admin/icon-actions";
import type { StyleReport } from "@/lib/pdf-style/report";
import {
  isHttpUrl,
  parseResumeStyleName,
  RESUME_STYLE_NAME_LIMIT,
  RESUME_STYLE_PDF_LIMIT,
} from "@/lib/resume-style";
import { Fragment, useState } from "react";

export type ResumeStyleItem = {
  id: string;
  name: string;
  previewPdf: string;
  hasFile: boolean;
  updatedAt: string;
};

const PAGE_SIZE = 6;

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const pageButtonClass =
  "inline-flex h-8 items-center justify-center rounded-lg border border-[#e3dcd2] bg-white px-3 font-medium disabled:opacity-40";

const fieldClass =
  "w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]";

const TABS = [
  {
    id: "resume",
    label: "Resume",
    empty: "No resume styles yet.",
    folder: "Resume Style",
    api: "/api/admin/resume-styles",
  },
  {
    id: "cover-letter",
    label: "Cover letter",
    empty: "No cover letter styles yet.",
    folder: "Cover Letter Style",
    api: "/api/admin/cover-letter-styles",
  },
] as const;

export function ResumeStyleList({
  resumes,
  coverLetters,
}: {
  resumes: ResumeStyleItem[];
  coverLetters: ResumeStyleItem[];
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("resume");

  return (
    <section>
      <h1 className="font-serif text-4xl tracking-tight">Resume & Cover letter</h1>
      <div className="mt-8 flex gap-6 border-b border-[#e6dfd4]" role="tablist" aria-label="Style type">
        {TABS.map((item) => {
          const selected = item.id === tab;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`-mb-px border-b-2 pb-3 text-sm font-semibold ${
                selected ? "border-[#e87722] text-[#1c2740]" : "border-transparent text-[#6d7b8a]"
              }`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      {TABS.map((item) => (
        <StyleCollection
          key={item.id}
          hidden={tab !== item.id}
          folder={item.folder}
          empty={item.empty}
          api={item.api}
          styles={item.id === "resume" ? resumes : coverLetters}
        />
      ))}
    </section>
  );
}

function StyleCollection({
  hidden,
  folder,
  empty,
  api,
  styles,
}: {
  hidden: boolean;
  folder: string;
  empty: string;
  api: string;
  styles: ResumeStyleItem[];
}) {
  const [items, setItems] = useState(styles);
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [addKey, setAddKey] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editKey, setEditKey] = useState(0);
  const [error, setError] = useState("");
  const [detected, setDetected] = useState<{ name: string; report: StyleReport } | null>(null);
  const [pending, setPending] = useState<"add" | "save" | "delete" | null>(null);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = items.slice(start, start + PAGE_SIZE);

  function startEdit(style: ResumeStyleItem) {
    setError("");
    setAdding(false);
    setEditingId(style.id);
    setEditName(style.name);
    setEditFile(null);
    setEditKey((current) => current + 1);
  }

  function closeAdd() {
    setAdding(false);
    setDraftName("");
    setDraftFile(null);
    setAddKey((current) => current + 1);
    setError("");
  }

  async function createStyle() {
    const problem = validateStyle(draftName, draftFile, true);
    if (problem) {
      setError(problem);
      return;
    }
    setPending("add");
    setError("");
    setDetected(null);
    try {
      const response = await fetch(api, {
        method: "POST",
        body: styleForm(draftName, draftFile),
      });
      const data = (await response.json()) as { error?: string; style?: ResumeStyleItem; report?: StyleReport };
      if (!response.ok || !data.style) {
        setError(data.error || "Could not add this style.");
        return;
      }
      if (data.report) setDetected({ name: data.style.name, report: data.report });
      setItems((current) => {
        const next = [...current, data.style as ResumeStyleItem];
        setPage(Math.ceil(next.length / PAGE_SIZE));
        return next;
      });
      closeAdd();
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function saveEdit(id: string) {
    const problem = validateStyle(editName, editFile, false);
    if (problem) {
      setError(problem);
      return;
    }
    setPending("save");
    setError("");
    setDetected(null);
    try {
      const response = await fetch(`${api}/${id}`, {
        method: "PATCH",
        body: styleForm(editName, editFile),
      });
      const data = (await response.json()) as { error?: string; style?: ResumeStyleItem; report?: StyleReport };
      if (!response.ok || !data.style) {
        setError(data.error || "Could not save this style.");
        return;
      }
      if (data.report) setDetected({ name: data.style.name, report: data.report });
      setItems((current) => current.map((item) => (item.id === id ? (data.style as ResumeStyleItem) : item)));
      setEditingId(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(null);
    }
  }

  async function remove(id: string) {
    setPending("delete");
    setError("");
    try {
      const response = await fetch(`${api}/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error || "Could not delete this style.");
        return;
      }
      setItems((current) => current.filter((item) => item.id !== id));
      if (editingId === id) setEditingId(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(null);
    }
  }

  return (
    <section className={hidden ? "hidden" : "mt-6"} hidden={hidden}>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <p className="max-w-xl text-sm text-[#6d7b8a]">
          Upload a sample PDF. It is saved in this account&apos;s Google Drive, inside the {folder} folder.
        </p>
        {adding ? (
          <form
            className="flex w-full max-w-xl flex-col gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void createStyle();
            }}
          >
            <input
              className={fieldClass}
              value={draftName}
              onChange={(event) => setDraftName(event.target.value)}
              placeholder="Style name"
              aria-label="Style name"
              maxLength={RESUME_STYLE_NAME_LIMIT}
              autoFocus
            />
            <input
              key={addKey}
              className={fieldClass}
              type="file"
              accept="application/pdf,.pdf"
              aria-label="PDF file"
              onChange={(event) => setDraftFile(event.target.files?.[0] ?? null)}
            />
            <div className="flex gap-2">
              <button className={bordered} type="submit" disabled={pending !== null}>
                {pending === "add" ? "Uploading…" : "Add"}
              </button>
              <button className={bordered} type="button" onClick={closeAdd}>
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <button className={bordered} type="button" onClick={() => setAdding(true)}>
            + Add
          </button>
        )}
      </div>

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      {detected ? (
        <div className="mt-4 rounded-2xl border border-[#e6dfd4] bg-white p-4 text-sm" role="status">
          <div className="flex items-start justify-between gap-4">
            <p className="font-medium">Style read from “{detected.name}”</p>
            <button className={pageButtonClass} type="button" onClick={() => setDetected(null)}>
              Close
            </button>
          </div>
          <dl className="mt-3 grid gap-x-4 gap-y-1 sm:grid-cols-[max-content_1fr]">
            {detected.report.items.map((item) => (
              <Fragment key={item.label}>
                <dt className="text-[#6d7b8a]">{item.label}</dt>
                <dd>{item.value}</dd>
              </Fragment>
            ))}
          </dl>
          {detected.report.notes.length ? (
            <ul className="mt-3 list-disc pl-5 text-amber-800">
              {detected.report.notes.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      {items.length === 0 ? (
        <p className="mt-8 text-sm text-[#6d7b8a]">{empty}</p>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {pageItems.map((style) => (
            <li key={style.id} className="overflow-hidden rounded-2xl border border-[#e6dfd4] bg-white">
              <FirstPage
                name={style.name}
                href={style.previewPdf}
                src={style.hasFile ? `${api}/${style.id}/preview?v=${encodeURIComponent(style.updatedAt)}` : ""}
              />
              <div className="flex flex-col gap-3 p-4">
                {editingId === style.id ? (
                  <form
                    className="flex flex-col gap-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void saveEdit(style.id);
                    }}
                  >
                    <input
                      className={fieldClass}
                      value={editName}
                      onChange={(event) => setEditName(event.target.value)}
                      aria-label="Style name"
                      maxLength={RESUME_STYLE_NAME_LIMIT}
                      autoFocus
                    />
                    <input
                      key={`${style.id}-${editKey}`}
                      className={fieldClass}
                      type="file"
                      accept="application/pdf,.pdf"
                      aria-label="Replacement PDF file"
                      onChange={(event) => setEditFile(event.target.files?.[0] ?? null)}
                    />
                    <p className="text-xs text-[#6d7b8a]">Leave the file empty to keep the current PDF.</p>
                    <div className="flex gap-2">
                      <button
                        className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                        type="submit"
                        disabled={pending !== null}
                      >
                        {pending === "save" ? "Saving…" : "Save"}
                      </button>
                      <button
                        className={bordered}
                        type="button"
                        onClick={() => {
                          setEditingId(null);
                          setError("");
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <>
                    <p className="font-medium">{style.name}</p>
                    <div className="flex gap-2">
                      <IconAction tip="Edit" onClick={() => startEdit(style)}>
                        <PencilIcon />
                      </IconAction>
                      <IconAction tip="Delete" disabled={pending !== null} onClick={() => remove(style.id)}>
                        <TrashIcon />
                      </IconAction>
                    </div>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 ? (
        <div className="mt-4 flex flex-col gap-3 text-sm text-[#3f4a55] sm:flex-row sm:items-center sm:justify-between">
          <p>
            {start + 1}–{start + pageItems.length} of {items.length}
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
      ) : null}
    </section>
  );
}

function FirstPage({ name, href, src }: { name: string; href: string; src: string }) {
  const [failed, setFailed] = useState(false);
  const frame = (
    <div
      className={`h-[300px] shrink-0 overflow-x-hidden overflow-y-auto bg-[#f3f0ea] ${
        !src || failed ? "flex items-center justify-center" : ""
      }`}
    >
      {!src || failed ? (
        <p className="px-4 text-center text-sm text-[#6d7b8a]">
          {src ? "Could not show this PDF." : "No preview"}
        </p>
      ) : (
        // The first page is the content; the style name is shown under the card.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="block w-full" onError={() => setFailed(true)} />
      )}
    </div>
  );

  if (!src || failed || !isHttpUrl(href)) return frame;
  return (
    <a href={href} target="_blank" rel="noreferrer" aria-label={`Open ${name}`}>
      {frame}
    </a>
  );
}

function styleForm(name: string, file: File | null) {
  const body = new FormData();
  body.set("name", name.trim());
  if (file) body.set("file", file);
  return body;
}

function validateStyle(name: string, file: File | null, fileRequired: boolean) {
  const parsed = parseResumeStyleName(name);
  if (parsed.error) return parsed.error;
  if (!file) return fileRequired ? "Choose a PDF file." : null;
  const filename = file.name.toLowerCase();
  const typeOk =
    file.type === "application/pdf" || file.type === "application/x-pdf" || filename.endsWith(".pdf");
  if (!typeOk || file.size === 0) return "Choose a PDF file.";
  if (file.size > RESUME_STYLE_PDF_LIMIT) return "That PDF is too large.";
  return null;
}
