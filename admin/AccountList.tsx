"use client";

import { pickDriveFolder } from "@/admin/google-picker";
import { useState } from "react";

export type AccountItem = {
  id: string;
  email: string;
  password: string;
  permission: string[];
  googleConnectionId: string | null;
  driveFolderId: string;
  driveFolderName: string;
  googleEmail: string | null;
};

type DriveConnection = {
  id: string;
  email: string;
  folderId: string;
  folderName: string;
};

type AssignableProfile = {
  id: string;
  name: string;
  email: string;
  enabled: boolean;
  held: boolean;
};

const PERMISSIONS = ["admin", "job gather", "bid"];

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800";

export function AccountList({ accounts }: { accounts: AccountItem[] }) {
  const [items, setItems] = useState(accounts);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState({ email: "", password: "", permission: ["admin"] });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ email: "", password: "", permission: ["admin"] });
  const [visibleId, setVisibleId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [driveAccount, setDriveAccount] = useState<AccountItem | null>(null);
  const [driveConnections, setDriveConnections] = useState<DriveConnection[]>([]);
  const [driveConnectionId, setDriveConnectionId] = useState("");
  const [driveFolderId, setDriveFolderId] = useState("");
  const [driveFolderName, setDriveFolderName] = useState("");
  const [driveError, setDriveError] = useState("");
  const [savingDrive, setSavingDrive] = useState(false);
  const [arranging, setArranging] = useState<AccountItem | null>(null);
  const [choices, setChoices] = useState<AssignableProfile[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [loadingProfiles, setLoadingProfiles] = useState(false);
  const [savingProfiles, setSavingProfiles] = useState(false);
  const [arrangeError, setArrangeError] = useState("");

  function startEdit(account: AccountItem) {
    setError("");
    setAdding(false);
    setEditingId(account.id);
    setEdit({
      email: account.email,
      password: account.password,
      permission: account.permission,
    });
  }

  async function createAccount() {
    if (!draft.email.trim() || !draft.password || draft.permission.length === 0) {
      setError("Email, password, and at least one permission are required.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch("/api/admin/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(draft),
      });
      const data = (await response.json()) as { error?: string; account?: AccountItem };
      if (!response.ok || !data.account) {
        setError(data.error || "Could not add this account.");
        return;
      }
      setItems((current) => [...current, data.account as AccountItem]);
      setDraft({ email: "", password: "", permission: ["admin"] });
      setAdding(false);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function saveEdit(id: string) {
    if (!edit.email.trim() || !edit.password || edit.permission.length === 0) {
      setError("Email, password, and at least one permission are required.");
      return;
    }
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/accounts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(edit),
      });
      const data = (await response.json()) as { error?: string; account?: AccountItem };
      if (!response.ok || !data.account) {
        setError(data.error || "Could not save this account.");
        return;
      }
      setItems((current) => current.map((item) => (item.id === id ? (data.account as AccountItem) : item)));
      setEditingId(null);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function openDrive(account: AccountItem) {
    setDriveAccount(account);
    setDriveConnectionId(account.googleConnectionId ?? "");
    setDriveFolderId(account.driveFolderId);
    setDriveFolderName(account.driveFolderName);
    setDriveError("");
    try {
      const response = await fetch("/api/admin/google/settings");
      const data = (await response.json()) as { error?: string; connections?: DriveConnection[] };
      if (!response.ok) {
        setDriveError(data.error || "Could not load Google accounts.");
        return;
      }
      setDriveConnections(data.connections ?? []);
    } catch {
      setDriveError("Network error. Please try again.");
    }
  }

  async function chooseAccountFolder() {
    if (!driveConnectionId) {
      setDriveError("Choose a Google account first.");
      return;
    }
    setDriveError("");
    try {
      const folder = await pickDriveFolder(driveConnectionId);
      if (!folder) return;
      setDriveFolderId(folder.id);
      setDriveFolderName(folder.name);
    } catch (loadError) {
      setDriveError(loadError instanceof Error ? loadError.message : "Could not open Google Drive.");
    }
  }

  async function saveDrive() {
    if (!driveAccount) return;
    setSavingDrive(true);
    setDriveError("");
    try {
      const response = await fetch(`/api/admin/accounts/${driveAccount.id}/drive`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          googleConnectionId: driveConnectionId || null,
          folderId: driveFolderId,
          folderName: driveFolderName,
        }),
      });
      const data = (await response.json()) as {
        error?: string;
        googleConnectionId?: string | null;
        driveFolderId?: string;
        driveFolderName?: string;
        googleEmail?: string | null;
      };
      if (!response.ok) {
        setDriveError(data.error || "Could not save this Google Drive assignment.");
        return;
      }
      setItems((current) =>
        current.map((item) =>
          item.id === driveAccount.id
            ? {
                ...item,
                googleConnectionId: data.googleConnectionId ?? null,
                driveFolderId: data.driveFolderId ?? "",
                driveFolderName: data.driveFolderName ?? "",
                googleEmail: data.googleEmail ?? null,
              }
            : item,
        ),
      );
      setDriveAccount(null);
    } catch {
      setDriveError("Network error. Please try again.");
    } finally {
      setSavingDrive(false);
    }
  }

  async function openArrange(account: AccountItem) {
    setArranging(account);
    setChoices([]);
    setSelectedIds([]);
    setArrangeError("");
    setLoadingProfiles(true);
    try {
      const response = await fetch(`/api/admin/accounts/${account.id}/profiles`);
      const data = (await response.json()) as { error?: string; profiles?: AssignableProfile[] };
      if (!response.ok || !data.profiles) {
        setArrangeError(data.error || "Could not load profiles.");
        return;
      }
      setChoices(data.profiles);
      setSelectedIds(data.profiles.filter((profile) => profile.held).map((profile) => profile.id));
    } catch {
      setArrangeError("Network error. Please try again.");
    } finally {
      setLoadingProfiles(false);
    }
  }

  function toggleProfile(id: string) {
    setSelectedIds((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id],
    );
  }

  async function saveProfiles() {
    if (!arranging) return;
    setSavingProfiles(true);
    setArrangeError("");
    try {
      const response = await fetch(`/api/admin/accounts/${arranging.id}/profiles`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profileIds: selectedIds }),
      });
      const data = (await response.json()) as { error?: string; profiles?: AssignableProfile[] };
      if (!response.ok || !data.profiles) {
        setArrangeError(data.error || "Could not save these profiles.");
        return;
      }
      setArranging(null);
    } catch {
      setArrangeError("Network error. Please try again.");
    } finally {
      setSavingProfiles(false);
    }
  }

  async function remove(id: string) {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/accounts/${id}`, { method: "DELETE" });
      if (!response.ok) {
        const data = (await response.json()) as { error?: string };
        setError(data.error || "Could not delete this account.");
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
        <h1 className="font-serif text-5xl tracking-tight">Accounts</h1>
        {adding ? null : (
          <button className={bordered} type="button" onClick={() => setAdding(true)}>
            + Add
          </button>
        )}
      </div>

      {adding ? (
        <form
          className="mt-6 grid items-start gap-3 rounded-2xl border border-neutral-200 bg-white p-5 sm:grid-cols-[1fr_1fr_12rem_auto]"
          onSubmit={(event) => {
            event.preventDefault();
            void createAccount();
          }}
        >
          <input
            className={fieldClass}
            type="email"
            value={draft.email}
            placeholder="Email"
            aria-label="Email"
            onChange={(event) => setDraft((current) => ({ ...current, email: event.target.value }))}
          />
          <input
            className={fieldClass}
            type="text"
            value={draft.password}
            placeholder="Password"
            aria-label="Password"
            onChange={(event) => setDraft((current) => ({ ...current, password: event.target.value }))}
          />
          <PermissionSelect
            value={draft.permission}
            onChange={(permission) => setDraft((current) => ({ ...current, permission }))}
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
                setError("");
              }}
            >
              Cancel
            </button>
          </div>
        </form>
      ) : null}

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <ul className="mt-8 space-y-3">
        {items.map((account) => (
          <li key={account.id} className="rounded-2xl border border-neutral-200 bg-white px-5 py-4">
            {editingId === account.id ? (
              <form
                className="grid items-start gap-3 sm:grid-cols-[1fr_1fr_12rem_auto]"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveEdit(account.id);
                }}
              >
                <input
                  className={fieldClass}
                  type="email"
                  value={edit.email}
                  aria-label="Email"
                  onChange={(event) => setEdit((current) => ({ ...current, email: event.target.value }))}
                />
                <input
                  className={fieldClass}
                  type="text"
                  value={edit.password}
                  aria-label="Password"
                  onChange={(event) => setEdit((current) => ({ ...current, password: event.target.value }))}
                />
                <PermissionSelect
                  value={edit.permission}
                  onChange={(permission) => setEdit((current) => ({ ...current, permission }))}
                />
                <div className="flex gap-2">
                  <button
                    className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                    type="submit"
                    disabled={pending}
                  >
                    Save
                  </button>
                  <button className={bordered} type="button" onClick={() => setEditingId(null)}>
                    Cancel
                  </button>
                </div>
              </form>
            ) : (
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="grid flex-1 gap-3 sm:grid-cols-3">
                  <div>
                    <p className="text-xs font-medium text-neutral-500">Email</p>
                    <p className="mt-1 break-all text-sm">{account.email}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-neutral-500">Password</p>
                    <p className="mt-1 flex items-center gap-2 text-sm">
                      <span>{visibleId === account.id ? account.password : "••••••"}</span>
                      <button
                        className="text-neutral-500"
                        type="button"
                        aria-label={visibleId === account.id ? "Hide password" : "Show password"}
                        onClick={() => setVisibleId((current) => (current === account.id ? null : account.id))}
                      >
                        {visibleId === account.id ? <EyeOffIcon /> : <EyeIcon />}
                      </button>
                    </p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-neutral-500">Permission</p>
                    <p className="mt-1 text-sm capitalize">{account.permission.join(", ")}</p>
                    <p className="mt-2 text-xs text-neutral-500">
                      {account.googleEmail
                        ? `${account.googleEmail}${account.driveFolderName ? ` / ${account.driveFolderName}` : ""}`
                        : "No Google Drive"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button className={bordered} type="button" onClick={() => void openDrive(account)}>
                    Google Drive
                  </button>
                  <button className={bordered} type="button" onClick={() => void openArrange(account)}>
                    Arrange profiles
                  </button>
                  <button className={bordered} type="button" onClick={() => startEdit(account)}>
                    Edit
                  </button>
                  <button className={bordered} type="button" disabled={pending} onClick={() => remove(account.id)}>
                    Delete
                  </button>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {driveAccount ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/40 p-4"
          onClick={() => setDriveAccount(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="account-drive-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="account-drive-title" className="text-xl font-semibold">
              Google Drive
            </h2>
            <p className="mt-1 break-all text-sm text-neutral-500">{driveAccount.email}</p>
            <label className="mt-5 block text-sm font-medium">
              Google account
              <select
                className={`${fieldClass} mt-1`}
                value={driveConnectionId}
                onChange={(event) => {
                  setDriveConnectionId(event.target.value);
                  setDriveFolderId("");
                  setDriveFolderName("");
                }}
              >
                <option value="">No Google account</option>
                {driveConnections.map((connection) => (
                  <option key={connection.id} value={connection.id}>
                    {connection.email}
                  </option>
                ))}
              </select>
            </label>
            <div className="mt-4 flex items-center justify-between gap-3">
              <p className="text-sm text-neutral-600">{driveFolderName || "No destination folder"}</p>
              <button className={bordered} type="button" onClick={() => void chooseAccountFolder()}>
                Choose folder
              </button>
            </div>
            {driveError ? <p className="mt-3 text-sm text-red-700">{driveError}</p> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button className={bordered} type="button" onClick={() => setDriveAccount(null)}>
                Cancel
              </button>
              <button
                className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={savingDrive}
                onClick={() => void saveDrive()}
              >
                {savingDrive ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {arranging ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-neutral-900/40 p-4"
          onClick={() => setArranging(null)}
        >
          <div
            className="flex max-h-[80vh] w-full max-w-lg flex-col rounded-2xl bg-white p-6 shadow-lg"
            role="dialog"
            aria-modal="true"
            aria-labelledby="arrange-profiles-title"
            onClick={(event) => event.stopPropagation()}
          >
            <h2 id="arrange-profiles-title" className="text-xl font-semibold">
              Arrange profiles
            </h2>
            <p className="mt-1 break-all text-sm text-neutral-500">{arranging.email}</p>
            <div className="mt-5 min-h-0 flex-1 space-y-5 overflow-y-auto">
              {loadingProfiles ? (
                <p className="text-sm text-neutral-500">Loading profiles…</p>
              ) : (
                <>
                  <ProfileChecks
                    title="Held by this account"
                    profiles={choices.filter((profile) => selectedIds.includes(profile.id))}
                    selectedIds={selectedIds}
                    onToggle={toggleProfile}
                  />
                  <ProfileChecks
                    title="Not held by any account"
                    profiles={choices.filter((profile) => !selectedIds.includes(profile.id))}
                    selectedIds={selectedIds}
                    onToggle={toggleProfile}
                  />
                </>
              )}
            </div>
            {arrangeError ? <p className="mt-3 text-sm text-red-700">{arrangeError}</p> : null}
            <div className="mt-6 flex justify-end gap-2">
              <button className={bordered} type="button" onClick={() => setArranging(null)}>
                Cancel
              </button>
              <button
                className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                type="button"
                disabled={loadingProfiles || savingProfiles}
                onClick={() => void saveProfiles()}
              >
                {savingProfiles ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}

function ProfileChecks({
  title,
  profiles,
  selectedIds,
  onToggle,
}: {
  title: string;
  profiles: AssignableProfile[];
  selectedIds: string[];
  onToggle: (id: string) => void;
}) {
  return (
    <div>
      <h3 className="text-sm font-medium text-neutral-800">{title}</h3>
      {profiles.length === 0 ? (
        <p className="mt-2 text-sm text-neutral-500">None</p>
      ) : (
        <div className="mt-2 space-y-2">
          {profiles.map((profile) => (
            <label
              key={profile.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-neutral-300 px-3 py-2.5 text-sm"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(profile.id)}
                onChange={() => onToggle(profile.id)}
              />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{profile.name}</span>
                <span className="mt-0.5 block truncate text-neutral-500">{profile.email}</span>
              </span>
              <span className="w-16 shrink-0 text-right text-neutral-500">
                {profile.enabled ? "Enabled" : "Disabled"}
              </span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

function PermissionSelect({
  value,
  onChange,
}: {
  value: string[];
  onChange: (value: string[]) => void;
}) {
  return (
    <select
      className={`${fieldClass} h-24`}
      multiple
      value={value}
      aria-label="Permission"
      onChange={(event) =>
        onChange([...event.target.selectedOptions].map((option) => option.value))
      }
    >
      {PERMISSIONS.map((permission) => (
        <option key={permission} value={permission}>
          {permission}
        </option>
      ))}
    </select>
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
