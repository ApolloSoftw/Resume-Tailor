"use client";

import { API_KEY_PURPOSES, type ApiKeyPurpose } from "@/lib/api-key-purpose";
import { useState } from "react";

export type ApiKeyAccount = {
  id: string;
  name: string;
};

export type ApiKeyItem = {
  id: string;
  purpose: string;
  model: string;
  configured: boolean;
  accountId: string;
  accountName: string;
};

const bordered =
  "inline-flex items-center justify-center rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";
const field =
  "rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]";
const purposeLabel = "font-semibold uppercase tracking-[0.14em]";

type Draft = {
  purpose: string;
  model: string;
  value: string;
  accountId: string;
  id: string | null;
};

export function ApiKeyList({ items, accounts }: { items: ApiKeyItem[]; accounts: ApiKeyAccount[] }) {
  const [rows, setRows] = useState(items);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function startAdd() {
    setError("");
    setDraft({
      purpose: API_KEY_PURPOSES[0],
      model: "",
      value: "",
      accountId: accounts[0]?.id ?? "",
      id: null,
    });
  }

  function startEdit(item: ApiKeyItem) {
    setError("");
    setDraft({
      purpose: item.purpose,
      model: item.model,
      value: "",
      accountId: item.accountId,
      id: item.id,
    });
  }

  async function save() {
    if (!draft) return;
    const model = draft.model.trim();
    const value = draft.value.trim();
    if (!draft.accountId && !draft.id) {
      setError("Choose an admin account.");
      return;
    }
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
        body: JSON.stringify({
          purpose: draft.purpose,
          model,
          value,
          accountId: draft.accountId,
        }),
      });
      const data = (await response.json()) as { error?: string; key?: ApiKeyItem };
      if (!response.ok || !data.key) {
        setError(data.error || "Could not save this API key.");
        return;
      }
      const saved = data.key;
      setRows((current) => {
        const without = current.filter((row) => row.id !== saved.id);
        return [...without, saved].sort((left, right) => {
          const account = left.accountName.localeCompare(right.accountName);
          return account !== 0 ? account : left.purpose.localeCompare(right.purpose);
        });
      });
      setDraft(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  const purposes = [
    ...API_KEY_PURPOSES,
    ...rows.map((row) => row.purpose).filter((purpose) => !API_KEY_PURPOSES.includes(purpose as ApiKeyPurpose)),
  ];

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-serif text-4xl tracking-tight">API keys</h1>
          <p className="mt-3 text-lg text-[#6d7b8a]">
            Each admin account can use its own <span className={purposeLabel}>jobgather</span>,{" "}
            <span className={purposeLabel}>resume</span>, and <span className={purposeLabel}>QA</span> keys. Stored keys stay hidden.
          </p>
        </div>
        {draft ? null : (
          <button className={bordered} type="button" onClick={startAdd} disabled={accounts.length === 0}>
            + Add
          </button>
        )}
      </div>
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      {draft ? (
        <form
          className="mt-6 flex flex-wrap items-center gap-2 rounded-2xl border border-[#e6dfd4] bg-white p-4"
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <select
            className={`${field} w-48`}
            value={draft.accountId}
            onChange={(event) => setDraft({ ...draft, accountId: event.target.value })}
            aria-label="Account"
          >
            {draft.id && !draft.accountId ? <option value="">Shared</option> : null}
            {accounts.map((account) => (
              <option key={account.id} value={account.id}>
                {account.name}
              </option>
            ))}
          </select>
          <select
            className={`${field} w-36`}
            value={draft.purpose}
            onChange={(event) => setDraft({ ...draft, purpose: event.target.value })}
            aria-label="Purpose"
          >
            {purposes.map((purpose) => (
              <option key={purpose} value={purpose}>
                {purpose}
              </option>
            ))}
          </select>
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
              setDraft(null);
              setError("");
            }}
          >
            Cancel
          </button>
        </form>
      ) : null}

      <div className="mt-8 overflow-hidden rounded-2xl border border-[#e6dfd4] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#e6dfd4] text-[#6d7b8a]">
            <tr>
              <th className="px-5 py-3 font-medium">Account</th>
              <th className="px-5 py-3 font-medium">Purpose</th>
              <th className="px-5 py-3 font-medium">Model</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3 font-medium" />
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td className="px-5 py-4 text-[#6d7b8a]" colSpan={5}>
                  No API keys yet.
                </td>
              </tr>
            ) : (
              rows.map((item) => (
                <tr key={item.id} className="border-b border-[#f3eee7] last:border-b-0">
                  <td className="px-5 py-4">{item.accountName}</td>
                  <td className={`px-5 py-4 text-xs ${purposeLabel}`}>{item.purpose}</td>
                  <td className="px-5 py-4">{item.model || "—"}</td>
                  <td className="px-5 py-4">{item.configured ? "Configured" : "Not set"}</td>
                  <td className="px-5 py-4 text-right">
                    <button className={bordered} type="button" onClick={() => startEdit(item)}>
                      Edit
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
