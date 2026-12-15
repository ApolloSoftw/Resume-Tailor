"use client";

import { useState } from "react";

export type TechSkillItem = {
  id: string;
  name: string;
};

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

export function TechSkillList({ skills }: { skills: TechSkillItem[] }) {
  const [items, setItems] = useState(skills);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function startEdit(skill: TechSkillItem) {
    setError("");
    setAdding(false);
    setEditingId(skill.id);
    setEditName(skill.name);
  }

  async function createSkill() {
    const name = draft.trim();
    if (!name) {
      setError("Enter a skill name.");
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
        setError(data.error || "Could not add this skill.");
        return;
      }
      setItems((current) => [...current, data.skill as TechSkillItem]);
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
      setError("Enter a skill name.");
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
        setError(data.error || "Could not save this skill.");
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

  async function remove(id: string) {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/tech-skills/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error || "Could not delete this skill.");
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
        <h1 className="font-serif text-5xl tracking-tight">Tech skills</h1>
        {adding ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void createSkill();
            }}
          >
            <input
              className="w-64 rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Skill name"
              aria-label="Skill name"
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
            className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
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
                  className="w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800 sm:max-w-md"
                  value={editName}
                  onChange={(event) => setEditName(event.target.value)}
                  aria-label="Skill name"
                  autoFocus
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
                <p className="font-medium">{skill.name}</p>
                <div className="flex gap-2">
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
    </section>
  );
}
