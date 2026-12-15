"use client";

import { parseResumeStyleInput, RESUME_STYLE_NAME_LIMIT, RESUME_STYLE_PREVIEW_LIMIT, isHttpUrl } from "@/lib/resume-style";
import { useState } from "react";

export type ResumeStyleItem = {
  id: string;
  name: string;
  previewPdf: string;
};

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800";

export function ResumeStyleList({ styles }: { styles: ResumeStyleItem[] }) {
  const [items, setItems] = useState(styles);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ name: "", previewPdf: "" });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ name: "", previewPdf: "" });
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function startEdit(style: ResumeStyleItem) {
    setError("");
    setAdding(false);
    setEditingId(style.id);
    setEdit({ name: style.name, previewPdf: style.previewPdf });
  }

  async function createStyle() {
    const parsed = parseResumeStyleInput(draft);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/resume-styles", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: parsed.name, previewPdf: parsed.previewPdf }),
      });
      const data = (await response.json()) as { error?: string; style?: ResumeStyleItem };
      if (!response.ok || !data.style) {
        setError(data.error || "Could not add this style.");
        return;
      }
      setItems((current) => [...current, data.style as ResumeStyleItem]);
      setDraft({ name: "", previewPdf: "" });
      setAdding(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function saveEdit(id: string) {
    const parsed = parseResumeStyleInput(edit);
    if (parsed.error) {
      setError(parsed.error);
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/resume-styles/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: parsed.name, previewPdf: parsed.previewPdf }),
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
      setPending(false);
    }
  }

  async function remove(id: string) {
    setPending(true);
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
      setPending(false);
    }
  }

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <h1 className="font-serif text-5xl tracking-tight">Resume styles</h1>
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
              value={draft.name}
              onChange={(event) => setDraft((current) => ({ ...current, name: event.target.value }))}
              placeholder="Style name"
              aria-label="Style name"
              maxLength={RESUME_STYLE_NAME_LIMIT}
              autoFocus
            />
            <input
              className={fieldClass}
              value={draft.previewPdf}
              onChange={(event) => setDraft((current) => ({ ...current, previewPdf: event.target.value }))}
              placeholder="Preview PDF link"
              aria-label="Preview PDF link"
              maxLength={RESUME_STYLE_PREVIEW_LIMIT}
            />
            <div className="flex gap-2">
              <button className={bordered} type="submit" disabled={pending}>
                Add
              </button>
              <button
                className={bordered}
                type="button"
                onClick={() => {
                  setAdding(false);
                  setDraft({ name: "", previewPdf: "" });
                  setError("");
                }}
              >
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
        <ul className="mt-8 space-y-3">
          {items.map((style) => (
            <li
              key={style.id}
              className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              {editingId === style.id ? (
                <form
                  className="flex w-full flex-col gap-3"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveEdit(style.id);
                  }}
                >
                  <input
                    className={fieldClass}
                    value={edit.name}
                    onChange={(event) => setEdit((current) => ({ ...current, name: event.target.value }))}
                    aria-label="Style name"
                    maxLength={RESUME_STYLE_NAME_LIMIT}
                    autoFocus
                  />
                  <input
                    className={fieldClass}
                    value={edit.previewPdf}
                    onChange={(event) => setEdit((current) => ({ ...current, previewPdf: event.target.value }))}
                    aria-label="Preview PDF link"
                    maxLength={RESUME_STYLE_PREVIEW_LIMIT}
                  />
                  <div className="flex gap-2">
                    <button
                      className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                      type="submit"
                      disabled={pending}
                    >
                      Save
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
                  <div className="min-w-0">
                    <p className="font-medium">{style.name}</p>
                    {isHttpUrl(style.previewPdf) ? (
                      <a
                        className="mt-1 block break-all text-sm text-neutral-500 underline"
                        href={style.previewPdf}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {style.previewPdf}
                      </a>
                    ) : (
                      <p className="mt-1 break-all text-sm text-neutral-500">{style.previewPdf}</p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button className={bordered} type="button" onClick={() => startEdit(style)}>
                      Edit
                    </button>
                    <button className={bordered} type="button" disabled={pending} onClick={() => remove(style.id)}>
                      Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
