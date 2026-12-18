"use client";

import { PROMPT_LIMIT } from "@/lib/profile-fields";
import { useState } from "react";

export type TechSkillItem = {
  id: string;
  name: string;
  prompt: string;
};

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

export function TechSkillList({ skills }: { skills: TechSkillItem[] }) {
  const [items, setItems] = useState(skills);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [promptSkill, setPromptSkill] = useState<TechSkillItem | null>(null);
  const [promptDraft, setPromptDraft] = useState("");
  const [promptError, setPromptError] = useState("");
  const [savingPrompt, setSavingPrompt] = useState(false);

  function startEdit(skill: TechSkillItem) {
    setError("");
    setAdding(false);
    setEditingId(skill.id);
    setEditName(skill.name);
  }

  async function createSkill() {
    const name = draft.trim();
    if (!name) {
      setError("Enter a stack name.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/tech-skills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await response.json()) as { error?: string; skill?: TechSkillItem };
      if (!response.ok || !data.skill) {
        setError(data.error || "Could not add this stack.");
        return;
      }
      setItems((current) => [...current, { ...(data.skill as TechSkillItem), prompt: data.skill?.prompt ?? "" }]);
      setDraft("");
      setAdding(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function saveEdit(id: string) {
    const name = editName.trim();
    if (!name) {
      setError("Enter a stack name.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/tech-skills/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await response.json()) as { error?: string; skill?: TechSkillItem };
      if (!response.ok || !data.skill) {
        setError(data.error || "Could not save this stack.");
        return;
      }
      setItems((current) =>
        current.map((item) => (item.id === id ? { ...item, name: data.skill?.name ?? name } : item)),
      );
      setEditingId(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  function openPrompt(skill: TechSkillItem) {
    setError("");
    setPromptError("");
    setPromptSkill(skill);
    setPromptDraft(skill.prompt);
  }

  async function savePrompt() {
    if (!promptSkill) return;
    setSavingPrompt(true);
    setPromptError("");
    try {
      const response = await fetch(`/api/admin/tech-skills/${promptSkill.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt: promptDraft }),
      });
      const data = (await response.json()) as { error?: string; skill?: TechSkillItem };
      if (!response.ok || !data.skill) {
        setPromptError(data.error || "Could not save this prompt.");
        return;
      }
      const prompt = data.skill.prompt ?? promptDraft.trim();
      setItems((current) =>
        current.map((item) => (item.id === promptSkill.id ? { ...item, prompt } : item)),
      );
      setPromptSkill(null);
    } catch {
      setPromptError("Network error. Please try again.");
    } finally {
      setSavingPrompt(false);
    }
  }

  async function remove(id: string) {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/tech-skills/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error || "Could not delete this stack.");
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
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-serif text-4xl tracking-tight">Tech stack</h1>
        {adding ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void createSkill();
            }}
          >
            <input
              className="w-64 rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Stack name"
              aria-label="Stack name"
              autoFocus
            />
            <button className={bordered} type="submit" disabled={pending}>
              Add
            </button>
            <button
              className={bordered}
              type="button"
              onClick={() => {
                setAdding(false);
                setDraft("");
                setError("");
              }}
            >
              Cancel
            </button>
          </form>
        ) : (
          <button className={bordered} type="button" onClick={() => setAdding(true)}>
            + Add
          </button>
        )}
      </div>

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <ul className="mt-8 space-y-3">
        {items.map((skill) => (
          <li
            key={skill.id}
            className="flex flex-col gap-3 rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
          >
            {editingId === skill.id ? (
              <form
                className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveEdit(skill.id);
                }}
              >
                <input
                  className="w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722] sm:max-w-md"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  aria-label="Stack name"
                  autoFocus
                />
                <div className="flex gap-2">
                  <button
                    className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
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
                  <p className="font-medium">{skill.name}</p>
                  {skill.prompt ? (
                    <p className="mt-1 line-clamp-2 text-sm text-[#6d7b8a]">{skill.prompt}</p>
                  ) : null}
                </div>
                <div className="flex gap-2">
                  <button className={bordered} type="button" onClick={() => openPrompt(skill)}>
                    Prompt
                  </button>
                  <button className={bordered} type="button" onClick={() => startEdit(skill)}>
                    Edit
                  </button>
                  <button className={bordered} type="button" disabled={pending} onClick={() => remove(skill.id)}>
                    Delete
                  </button>
                </div>
              </>
            )}
          </li>
        ))}
      </ul>
      {promptSkill ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
          onClick={() => setPromptSkill(null)}
        >
          <div
            className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="basic-prompt-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="basic-prompt-title" className="text-xl font-semibold">
              Basic prompt
            </h2>
            <p className="mt-1 text-sm text-[#6d7b8a]">{promptSkill.name}</p>
            <textarea
              className="mt-5 min-h-72 w-full flex-1 resize-y rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]"
              rows={16}
              value={promptDraft}
              aria-label="Basic prompt"
              autoFocus
              onChange={(event) => setPromptDraft(event.target.value)}
            />
            <p className="mt-2 text-sm text-[#6d7b8a]">
              {promptDraft.length} / {PROMPT_LIMIT}
            </p>
            {promptError ? <p className="mt-3 text-sm text-red-700">{promptError}</p> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button className={bordered} type="button" onClick={() => setPromptSkill(null)}>
                Cancel
              </button>
              <button
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={savingPrompt}
                onClick={() => void savePrompt()}
              >
                {savingPrompt ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
