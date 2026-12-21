"use client";

import { useState } from "react";

export type BannedCompanyItem = {
  id: string;
  name: string;
};

const PAGE_SIZE = 10;

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";
const pageButtonClass =
  "inline-flex h-8 items-center justify-center rounded-lg border border-[#e3dcd2] bg-white px-3 font-medium disabled:opacity-40";

function sortCompanies(companies: BannedCompanyItem[]) {
  return [...companies].sort((a, b) => a.name.localeCompare(b.name));
}

function pageForCompany(companies: BannedCompanyItem[], id: string) {
  const index = companies.findIndex((item) => item.id === id);
  return index < 0 ? 1 : Math.floor(index / PAGE_SIZE) + 1;
}

export function BannedCompanyList({ companies }: { companies: BannedCompanyItem[] }) {
  const [items, setItems] = useState(companies);
  const [page, setPage] = useState(1);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState<BannedCompanyItem | null>(null);
  const pageCount = Math.max(1, Math.ceil(items.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const start = (currentPage - 1) * PAGE_SIZE;
  const pageItems = items.slice(start, start + PAGE_SIZE);

  async function createCompany() {
    const name = draft.trim();
    if (!name) {
      setError("Enter a company name.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/banned-companies", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await response.json()) as { error?: string; company?: BannedCompanyItem };
      if (!response.ok || !data.company) {
        setError(data.error || "Could not ban this company.");
        return;
      }
      const company = data.company as BannedCompanyItem;
      const next = sortCompanies([...items, company]);
      setItems(next);
      setPage(pageForCompany(next, company.id));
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
      setError("Enter a company name.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/banned-companies/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      const data = (await response.json()) as { error?: string; company?: BannedCompanyItem };
      if (!response.ok || !data.company) {
        setError(data.error || "Could not save this company.");
        return;
      }
      const company = data.company as BannedCompanyItem;
      const next = sortCompanies(items.map((item) => (item.id === id ? company : item)));
      setItems(next);
      setPage(pageForCompany(next, company.id));
      setEditingId(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function removeCompany() {
    if (!removing) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/banned-companies/${removing.id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error || "Could not remove this company.");
        return;
      }
      setItems((current) => current.filter((item) => item.id !== removing.id));
      if (editingId === removing.id) setEditingId(null);
      setRemoving(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section>
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-serif text-4xl tracking-tight">Banned companies</h1>
          <p className="mt-3 text-lg text-[#6d7b8a]">
            Jobs from these companies are not added, and pending bids for them cannot be saved.
          </p>
        </div>
        {adding ? (
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(event) => {
              event.preventDefault();
              void createCompany();
            }}
          >
            <input
              className="w-64 rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              placeholder="Company name"
              aria-label="Company name"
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
        {items.length === 0 ? (
          <li className="rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4 text-sm text-[#6d7b8a]">
            No banned companies yet.
          </li>
        ) : (
          pageItems.map((company) => (
            <li
              key={company.id}
              className="flex flex-col gap-3 rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between"
            >
              {editingId === company.id ? (
                <form
                  className="flex w-full flex-col gap-3 sm:flex-row sm:items-center sm:justify-between"
                  onSubmit={(event) => {
                    event.preventDefault();
                    void saveEdit(company.id);
                  }}
                >
                  <input
                    className="w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722] sm:max-w-md"
                    value={editName}
                    onChange={(event) => setEditName(event.target.value)}
                    aria-label="Company name"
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
                  <p className="font-medium">{company.name}</p>
                  <div className="flex gap-2">
                    <button
                      className={bordered}
                      type="button"
                      onClick={() => {
                        setError("");
                        setEditingId(company.id);
                        setEditName(company.name);
                      }}
                    >
                      Edit
                    </button>
                    <button className={bordered} type="button" disabled={pending} onClick={() => setRemoving(company)}>
                      Delete
                    </button>
                  </div>
                </>
              )}
            </li>
          ))
        )}
      </ul>

      <div className="mt-3 flex flex-col gap-3 text-sm text-[#3f4a55] sm:flex-row sm:items-center sm:justify-between">
        <p>
          {items.length === 0
            ? "0 banned companies"
            : `${start + 1}–${start + pageItems.length} of ${items.length}`}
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

      {removing ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
          onClick={() => setRemoving(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="remove-banned-company-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="remove-banned-company-title" className="text-xl font-semibold">
              Remove banned company
            </h2>
            <p className="mt-2 text-sm text-[#3f4a55]">Remove {removing.name} from the banned company list?</p>
            <div className="mt-6 flex justify-end gap-2">
              <button className={bordered} type="button" onClick={() => setRemoving(null)}>
                Cancel
              </button>
              <button
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={pending}
                onClick={() => void removeCompany()}
              >
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
