"use client";

import {
  isHttpUrl,
  parseResumeStyleName,
  RESUME_STYLE_NAME_LIMIT,
  RESUME_STYLE_PDF_LIMIT,
} from "@/lib/resume-style";
import { useState } from "react";

export type ResumeStyleItem = {
  id: string;
  name: string;
  previewPdf: string;
  hasFile: boolean;
  updatedAt: string;
};

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800";

export function ResumeStyleList({ styles }: { styles: ResumeStyleItem[] }) {
  const [items, setItems] = useState(styles);
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftFile, setDraftFile] = useState<File | null>(null);
  const [addKey, setAddKey] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editFile, setEditFile] = useState<File | null>(null);
  const [editKey, setEditKey] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState<"add" | "save" | "delete" | null>(null);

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
    try {
      const response = await fetch("/api/admin/resume-styles", {
        method: "POST",
        body: styleForm(draftName, draftFile),
      });
      const data = (await response.json()) as { error?: string; style?: ResumeStyleItem };
      if (!response.ok || !data.style) {
        setError(data.error || "Could not add this style.");
        return;
      }
      setItems((current) => [...current, data.style as ResumeStyleItem]);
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
    try {
      const response = await fetch(`/api/admin/resume-styles/${id}`, {
        method: "PATCH",
        body: styleForm(editName, editFile),
      });
      const data = (await response.json()) as { error?: string; style?: ResumeStyleItem };
      if (!response.ok || !data.style) {
        setError(data.error || "Could not save this style.");
        return;
      }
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
      const response = await fetch(`/api/admin/resume-styles/${id}`, { method: "DELETE" });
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
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-serif text-5xl tracking-tight">Resume styles</h1>
          <p className="mt-3 max-w-xl text-sm text-neutral-500">
            Upload a sample PDF. It is saved in this account&apos;s Google Drive, inside the Resume Style folder.
          </p>
        </div>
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

      {items.length === 0 ? (
        <p className="mt-8 text-sm text-neutral-500">No resume styles yet.</p>
      ) : (
        <ul className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {items.map((style) => (
            <li key={style.id} className="overflow-hidden rounded-2xl border border-neutral-200 bg-white">
              <FirstPage
                name={style.name}
                href={style.previewPdf}
                src={style.hasFile ? `/api/admin/resume-styles/${style.id}/preview?v=${encodeURIComponent(style.updatedAt)}` : ""}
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
                    <p className="text-xs text-neutral-500">Leave the file empty to keep the current PDF.</p>
                    <div className="flex gap-2">
                      <button
                        className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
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
                      <button className={bordered} type="button" onClick={() => startEdit(style)}>
                        Edit
                      </button>
                      <button className={bordered} type="button" disabled={pending !== null} onClick={() => remove(style.id)}>
                        Delete
                      </button>
                    </div>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function FirstPage({ name, href, src }: { name: string; href: string; src: string }) {
  const [failed, setFailed] = useState(false);
  const frame = (
    <div
      className={`h-[300px] shrink-0 overflow-x-hidden overflow-y-auto bg-neutral-100 ${
        !src || failed ? "flex items-center justify-center" : ""
      }`}
    >
      {!src || failed ? (
        <p className="px-4 text-center text-sm text-neutral-500">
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
