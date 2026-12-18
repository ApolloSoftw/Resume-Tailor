"use client";

import { DriveIcon, IconAction, PencilIcon, ProfilesIcon, TrashIcon } from "@/admin/icon-actions";
import { pickDriveFolder } from "@/admin/google-picker";
import { useState } from "react";

export type AccountItem = {
  id: string;
  name: string;
  email: string;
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
  heldBy: string[];
};

const PERMISSIONS = [
  { value: "admin", label: "Admin" },
  { value: "job gather", label: "Job gather" },
  { value: "bid", label: "Bid" },
];

const bordered =
  "inline-flex items-center justify-center gap-2 rounded-lg border border-[#e3dcd2] bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-[#e3dcd2] px-3 py-2 text-sm outline-none focus:border-[#e87722]";

export function AccountList({ accounts }: { accounts: AccountItem[] }) {
  const [items, setItems] = useState(accounts);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState({ permission: ["admin"] });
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
    setEditingId(account.id);
    setEdit({ permission: account.permission });
  }

  async function saveEdit(id: string) {
    if (edit.permission.length === 0) {
      setError("Choose at least one permission.");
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
        <h1 className="font-serif text-4xl tracking-tight">Permission</h1>
      </div>

      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <ul className="mt-8 space-y-3">
        {items.map((account) => (
          <li key={account.id} className="rounded-2xl border border-[#e6dfd4] bg-white px-5 py-4">
            {editingId === account.id ? (
              <form
                className="flex flex-wrap items-center gap-3"
                onSubmit={(event) => {
                  event.preventDefault();
                  void saveEdit(account.id);
                }}
              >
                <p className="min-w-44 flex-1 text-sm font-medium">{account.name || "—"}</p>
                <PermissionSelect
                  value={edit.permission}
                  onChange={(permission) => setEdit((current) => ({ ...current, permission }))}
                />
                <div className="flex gap-2">
                  <button
                    className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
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
                <div className="grid flex-1 gap-3 sm:grid-cols-2">
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Name</p>
                    <p className="mt-1 text-sm">{account.name || "—"}</p>
                  </div>
                  <div>
                    <p className="text-xs font-medium text-[#6d7b8a]">Permission</p>
                    <p className="mt-1 text-sm">
                      {PERMISSIONS.filter((permission) => account.permission.includes(permission.value))
                        .map((permission) => permission.label)
                        .join(", ") || "None"}
                    </p>
                    <p className="mt-2 text-xs text-[#6d7b8a]">
                      {account.googleEmail
                        ? `${account.googleEmail}${account.driveFolderName ? ` / ${account.driveFolderName}` : ""}`
                        : "No Google Drive"}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <IconAction tip="Google Drive" onClick={() => void openDrive(account)}>
                    <DriveIcon />
                  </IconAction>
                  {account.permission.length > 0 ? (
                    <IconAction tip="Arrange profiles" onClick={() => void openArrange(account)}>
                      <ProfilesIcon />
                    </IconAction>
                  ) : null}
                  <IconAction tip="Edit" onClick={() => startEdit(account)}>
                    <PencilIcon />
                  </IconAction>
                  <IconAction tip="Delete" disabled={pending} onClick={() => remove(account.id)}>
                    <TrashIcon />
                  </IconAction>
                </div>
              </div>
            )}
          </li>
        ))}
      </ul>
      {driveAccount ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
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
            <p className="mt-1 break-all text-sm text-[#6d7b8a]">{driveAccount.name || driveAccount.email}</p>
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
              <p className="text-sm text-[#3f4a55]">{driveFolderName || "No destination folder"}</p>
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
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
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
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#1c2740]/40 p-4"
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
            <p className="mt-1 break-all text-sm text-[#6d7b8a]">{arranging.name || arranging.email}</p>
            <div className="mt-5 min-h-0 flex-1 space-y-5 overflow-y-auto">
              {loadingProfiles ? (
                <p className="text-sm text-[#6d7b8a]">Loading profiles…</p>
              ) : (
                <>
                  <ProfileChecks
                    title="Held by this account"
                    profiles={choices.filter((profile) => selectedIds.includes(profile.id))}
                    selectedIds={selectedIds}
                    onToggle={toggleProfile}
                  />
                  <ProfileChecks
                    title="Available profiles"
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
                className="rounded-lg bg-[#e87722] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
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
      <h3 className="text-sm font-medium text-[#1c2740]">{title}</h3>
      {profiles.length === 0 ? (
        <p className="mt-2 text-sm text-[#6d7b8a]">None</p>
      ) : (
        <div className="mt-2 space-y-2">
          {profiles.map((profile) => (
            <label
              key={profile.id}
              className="flex cursor-pointer items-center gap-3 rounded-lg border border-[#e3dcd2] px-3 py-2.5 text-sm"
            >
              <input
                type="checkbox"
                checked={selectedIds.includes(profile.id)}
                onChange={() => onToggle(profile.id)}
              />
              <span className="min-w-0 flex-1">
                <span className="font-medium">{profile.name}</span>
                <span className="mt-0.5 block truncate text-[#6d7b8a]">{profile.email}</span>
                {profile.heldBy.length > 0 ? (
                  <span className="mt-0.5 block truncate text-[#6d7b8a]">
                    Also held by {profile.heldBy.join(", ")}
                  </span>
                ) : null}
              </span>
              <span className="w-16 shrink-0 text-right text-[#6d7b8a]">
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
  function toggle(permission: string) {
    onChange(
      value.includes(permission) ? value.filter((item) => item !== permission) : [...value, permission],
    );
  }

  return (
    <div className="flex h-10 items-center gap-1 rounded-lg border border-[#e3dcd2] bg-white p-1" role="group" aria-label="Permission">
      {PERMISSIONS.map((permission) => {
        const selected = value.includes(permission.value);
        return (
          <button
            key={permission.value}
            type="button"
            aria-pressed={selected}
            className={`h-full rounded-md px-2.5 text-sm whitespace-nowrap ${
              selected ? "bg-[#1c2740] font-medium text-white" : "text-[#6d7b8a] hover:bg-[#f6f1e8]"
            }`}
            onClick={() => toggle(permission.value)}
          >
            {permission.label}
          </button>
        );
      })}
    </div>
  );
}
