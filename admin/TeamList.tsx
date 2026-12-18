"use client";

import { BlockIcon, CheckIcon, HoverTip, iconButtonClass, PencilIcon, TrashIcon } from "@/admin/icon-actions";
import { useState } from "react";

export type TeamMember = {
  id: string;
  name: string;
  email: string;
  password: string;
  approved: boolean;
  permission: string[];
  profileCount: number;
};

const PERMISSION_LABELS: Record<string, string> = {
  admin: "Admin",
  "job gather": "Job gather",
  bid: "Bid",
};

function permissionLabel(permission: string[]) {
  const labels = permission.map((item) => PERMISSION_LABELS[item]).filter(Boolean);
  return labels.length > 0 ? labels.join(", ") : "None";
}

function profileLabel(member: TeamMember) {
  if (!member.permission.includes("admin")) return "Cannot hold profiles";
  if (member.profileCount === 1) return "1 profile";
  return `${member.profileCount} profiles`;
}

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]";

const emptyDraft = { name: "", email: "", password: "", approved: true };

export function TeamList({ members }: { members: TeamMember[] }) {
  const [items, setItems] = useState(members);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState(emptyDraft);
  const [visibleId, setVisibleId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  function startEdit(member: TeamMember) {
    setError("");
    setAdding(false);
    setEditingId(member.id);
    setEdit({
      name: member.name,
      email: member.email,
      password: member.password,
      approved: member.approved,
    });
  }

  async function createMember() {
    if (!draft.name.trim() || !draft.email.trim() || !draft.password) {
      setError("Name, email, and password are required.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/team", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = (await response.json()) as { error?: string; member?: TeamMember };
      if (!response.ok || !data.member) {
        setError(data.error || "Could not add this team member.");
        return;
      }
      setItems((current) => [...current, data.member as TeamMember]);
      setDraft(emptyDraft);
      setAdding(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function saveEdit(id: string) {
    if (!edit.name.trim() || !edit.email.trim() || !edit.password) {
      setError("Name, email, and password are required.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/team/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(edit),
      });
      const data = (await response.json()) as { error?: string; member?: TeamMember };
      if (!response.ok || !data.member) {
        setError(data.error || "Could not save this team member.");
        return;
      }
      setItems((current) => current.map((item) => (item.id === id ? (data.member as TeamMember) : item)));
      setEditingId(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function setApproved(member: TeamMember, approved: boolean) {
    if (member.approved === approved) return;
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/team/${member.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: member.name,
          email: member.email,
          password: member.password,
          approved,
        }),
      });
      const data = (await response.json()) as { error?: string; member?: TeamMember };
      if (!response.ok || !data.member) {
        setError(data.error || "Could not update this account.");
        return;
      }
      setItems((current) => current.map((item) => (item.id === member.id ? data.member as TeamMember : item)));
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
      const response = await fetch(`/api/admin/team/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error || "Could not delete this team member.");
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
        <h1 className="font-serif text-4xl tracking-tight">Team members</h1>
        {adding ? null : (
          <button className={bordered} type="button" onClick={() => setAdding(true)}>
            + Add
          </button>
        )}
      </div>

      {adding ? (
        <MemberForm
          framed
          value={draft}
          pending={pending}
          submitLabel="Add"
          onChange={setDraft}
          onSubmit={() => void createMember()}
          onCancel={() => {
            setAdding(false);
            setError("");
          }}
        />
      ) : null}

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}
      {items.some((member) => !member.approved) ? (
        <p className="mt-4 text-sm text-[#3f4a55]">
          {items.filter((member) => !member.approved).length} waiting for approval.
        </p>
      ) : null}

      <ul className="mt-8 space-y-3">
        {items.length === 0 ? (
          <li className="rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4 text-sm text-[#6d7b8a]">
            No team members yet.
          </li>
        ) : null}
        {[...items].sort((left, right) => Number(left.approved) - Number(right.approved)).map((member) => (
          <li key={member.id} className="rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4">
            {editingId === member.id ? (
              <MemberForm
                value={edit}
                pending={pending}
                submitLabel="Save"
                onChange={setEdit}
                onSubmit={() => void saveEdit(member.id)}
                onCancel={() => setEditingId(null)}
              />
            ) : (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="grid flex-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Name</p>
                    <p className="mt-1 text-sm">{member.name}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Email</p>
                    <p className="mt-1 break-all text-sm">{member.email}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Password</p>
                    <p className="mt-1 flex items-center gap-2 text-sm">
                      <span>{visibleId === member.id ? member.password : "••••••"}</span>
                      <button
                        className="text-[#6d7b8a]"
                        type="button"
                        aria-label={visibleId === member.id ? "Hide password" : "Show password"}
                        onClick={() => setVisibleId((current) => (current === member.id ? null : member.id))}
                      >
                        {visibleId === member.id ? <EyeOffIcon /> : <EyeIcon />}
                      </button>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Permission</p>
                    <p className="mt-1 text-sm">{permissionLabel(member.permission)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Profiles</p>
                    <p className="mt-1 text-sm">{profileLabel(member)}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Approved</p>
                    <p className="mt-1 text-sm">{member.approved ? "Yes" : "No"}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <HoverTip tip="Approve">
                    <button
                      className={iconButtonClass}
                      type="button"
                      aria-label="Approve"
                      disabled={pending || member.approved}
                      onClick={() => void setApproved(member, true)}
                    >
                      <CheckIcon />
                    </button>
                  </HoverTip>
                  <HoverTip tip="Not approve">
                    <button
                      className={iconButtonClass}
                      type="button"
                      aria-label="Not approve"
                      disabled={pending || !member.approved}
                      onClick={() => void setApproved(member, false)}
                    >
                      <BlockIcon />
                    </button>
                  </HoverTip>
                  <HoverTip tip="Edit">
                    <button className={iconButtonClass} type="button" aria-label="Edit" onClick={() => startEdit(member)}>
                      <PencilIcon />
                    </button>
                  </HoverTip>
                  <HoverTip tip="Delete">
                    <button
                      className={iconButtonClass}
                      type="button"
                      aria-label="Delete"
                      disabled={pending}
                      onClick={() => remove(member.id)}
                    >
                      <TrashIcon />
                    </button>
                  </HoverTip>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}

function MemberForm({
  framed = false,
  value,
  pending,
  submitLabel,
  onChange,
  onSubmit,
  onCancel,
}: {
  framed?: boolean;
  value: typeof emptyDraft;
  pending: boolean;
  submitLabel: string;
  onChange: (value: typeof emptyDraft) => void;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      className={`flex flex-wrap items-center gap-3 ${framed ? "mt-6 rounded-2xl border border-[#e6dfd4] bg-white p-5" : ""}`}
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
    >
      <div className="min-w-44 flex-1">
        <input
          className={fieldClass}
          value={value.name}
          placeholder="Name"
          aria-label="Name"
          onChange={(event) => onChange({ ...value, name: event.target.value })}
        />
      </div>
      <div className="min-w-56 flex-1">
        <input
          className={fieldClass}
          type="email"
          value={value.email}
          placeholder="Email"
          aria-label="Email"
          onChange={(event) => onChange({ ...value, email: event.target.value })}
        />
      </div>
      <div className="min-w-36 flex-1">
        <input
          className={fieldClass}
          value={value.password}
          placeholder="Password"
          aria-label="Password"
          onChange={(event) => onChange({ ...value, password: event.target.value })}
        />
      </div>
      <ApprovedSelect value={value.approved} onChange={(approved) => onChange({ ...value, approved })} />
      <div className="flex gap-2">
        <button
          className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          type="submit"
          disabled={pending}
        >
          {submitLabel}
        </button>
        <button className={bordered} type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function ApprovedSelect({ value, onChange }: { value: boolean; onChange: (value: boolean) => void }) {
  return (
    <div className="flex h-10 items-center gap-1 rounded-lg border border-[#e3dcd2] bg-white p-1" role="group" aria-label="Approved status">
      {[
        { label: "Yes", approved: true },
        { label: "No", approved: false },
      ].map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={value === option.approved}
          className={`h-full rounded-md px-3 text-sm ${
            value === option.approved ? "bg-[#1c2740] font-medium text-white" : "text-[#6d7b8a] hover:bg-[#f6f1e8]"
          }`}
          onClick={() => onChange(option.approved)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

function EyeIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z" stroke="currentColor" strokeWidth="1.6" />
      <circle cx="12" cy="12" r="2.5" stroke="currentColor" strokeWidth="1.6" />
    </svg>
  );
}

function EyeOffIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path d="M3 3l18 18" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M10.6 10.6A2.5 2.5 0 0 0 12 14.5 2.5 2.5 0 0 0 13.4 13.4" stroke="currentColor" strokeWidth="1.6" />
      <path
        d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.2 4.2M6.1 6.1C3.5 7.8 2 12 2 12s4 7 10 7a10.6 10.6 0 0 0 4.1-.8"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
