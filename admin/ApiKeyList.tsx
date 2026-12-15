"use client";

import { API_KEY_PURPOSES, type ApiKeyPurpose } from "@/lib/api-key-purpose";
import { Fragment, useState } from "react";

export type ApiKeyItem = {
  id: string;
  purpose: string;
  model: string;
  configured: boolean;
};

const bordered =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";
const field =
  "rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800";
const purposeLabel = "font-semibold uppercase tracking-[0.14em]";

type Draft = {
  purpose: string;
  model: string;
  value: string;
  id: string | null;
};

export function ApiKeyList({ items }: { items: ApiKeyItem[] }) {
  const [rows, setRows] = useState(items);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const purposes = [
    ...API_KEY_PURPOSES,
    ...rows.map((row) => row.purpose).filter((purpose) => !API_KEY_PURPOSES.includes(purpose as ApiKeyPurpose)),
  ];

  function startAdd(purpose: string) {
    setError("");
    setDraft({ purpose, model: "", value: "", id: null });
  }

  function startEdit(item: ApiKeyItem) {
    setError("");
    setDraft({ purpose: item.purpose, model: item.model, value: "", id: item.id });
  }

  async function save() {
    if (!draft) return;
    const model = draft.model.trim();
    const value = draft.value.trim();
    if (!model) {
      setError("Enter a model.");
      return;
    }
    if (!draft.id && !value) {
      setError("Enter an API key.");
      return;
    }

    setPending(true);
    setError("");
    try {
      const response = await fetch(draft.id ? `/api/admin/api-keys/${draft.id}` : "/api/admin/api-keys", {
        method: draft.id ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ purpose: draft.purpose, model, value }),
      });
      const data = (await response.json()) as { error?: string; key?: ApiKeyItem };
      if (!response.ok || !data.key) {
        setError(data.error || "Could not save this API key.");
        return;
      }
      const saved = data.key;
      setRows((current) => {
        const without = current.filter((row) => row.id !== saved.id && row.purpose !== saved.purpose);
        return [...without, saved];
      });
      setDraft(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <h1 className="font-serif text-5xl tracking-tight">API keys</h1>
      <p className="mt-3 text-lg text-neutral-500">
        Current status for <span className={purposeLabel}>jobgather</span>, <span className={purposeLabel}>resume</span>, and{" "}
        <span className={purposeLabel}>QA</span>. Stored keys stay hidden.
      </p>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <div className="mt-8 overflow-hidden rounded-2xl border border-neutral-200 bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-neutral-200 text-neutral-500">
            <tr>
              <th className="px-5 py-3 font-medium">Purpose</th>
              <th className="px-5 py-3 font-medium">Model</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {purposes.map((purpose) => {
              const item = rows.find((row) => row.purpose === purpose);
              const open = draft?.purpose === purpose;
              return (
                <Fragment key={purpose}>
                  <tr className="border-b border-neutral-100 last:border-b-0">
                    <td className={`px-5 py-4 text-xs ${purposeLabel}`}>{purpose}</td>
                    <td className="px-5 py-4">{item?.model || "—"}</td>
                    <td className="px-5 py-4">{item?.configured ? "Configured" : "Not set"}</td>
                    <td className="px-5 py-4 text-right">
                      {open ? null : item ? (
                        <button className={bordered} type="button" onClick={() => startEdit(item)}>
                          Edit
                        </button>
                      ) : (
                        <button className={bordered} type="button" onClick={() => startAdd(purpose)}>
                          Add
                        </button>
                      )}
                    </td>
                  </tr>
                  {open && draft ? (
                    <tr className="border-b border-neutral-100 last:border-b-0">
                      <td className="px-5 py-4" colSpan={4}>
                        <form
                          className="flex flex-wrap items-center gap-2"
                          onSubmit={(event) => {
                            event.preventDefault();
                            void save();
                          }}
                        >
                          <input
                            className={`${field} w-44`}
                            value={draft.model}
                            onChange={(event) => setDraft({ ...draft, model: event.target.value })}
                            placeholder="Model"
                            aria-label="Model"
                            autoFocus
                          />
                          <input
                            className={`${field} min-w-64 flex-1`}
                            type="password"
                            value={draft.value}
                            onChange={(event) => setDraft({ ...draft, value: event.target.value })}
                            placeholder={draft.id ? "Leave blank to keep the current key" : "API key"}
                            aria-label="API key"
                            autoComplete="new-password"
                          />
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
                              setDraft(null);
                              setError("");
                            }}
                          >
                            Cancel
                          </button>
                        </form>
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
