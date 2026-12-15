"use client";

import { pickDriveFolder } from "@/admin/google-picker";
import { useEffect, useState } from "react";

type Connection = {
  id: string;
  email: string;
  folderId: string;
  folderName: string;
};

const bordered =
  "inline-flex items-center justify-center rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-60";

const fieldClass =
  "w-full rounded-lg border border-neutral-300 px-3 py-2 text-sm outline-none focus:border-neutral-800";

export function GoogleDriveSettings() {
  const [clientId, setClientId] = useState("");
  const [clientSecret, setClientSecret] = useState("");
  const [hasClientSecret, setHasClientSecret] = useState(false);
  const [pickerApiKey, setPickerApiKey] = useState("");
  const [appId, setAppId] = useState("");
  const [redirectUri, setRedirectUri] = useState("");
  const [connections, setConnections] = useState<Connection[]>([]);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState(false);

  async function load() {
    const response = await fetch("/api/admin/google/settings");
    const data = (await response.json()) as {
      error?: string;
      clientId?: string;
      hasClientSecret?: boolean;
      pickerApiKey?: string;
      appId?: string;
      redirectUri?: string;
      connections?: Connection[];
    };
    if (!response.ok) {
      setError(data.error || "Could not load Google Drive settings.");
      return;
    }
    setClientId(data.clientId || "");
    setHasClientSecret(Boolean(data.hasClientSecret));
    setPickerApiKey(data.pickerApiKey || "");
    setAppId(data.appId || "");
    setRedirectUri(data.redirectUri || "");
    setConnections(data.connections || []);
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("google") === "connected") setNotice("Google account connected.");
    if (params.get("google") === "error") setError(params.get("reason") || "Could not connect Google.");
    void load().catch(() => setError("Network error. Please try again."));
  }, []);

  async function saveSettings() {
    setPending(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/google/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientId, clientSecret, pickerApiKey, appId }),
      });
      const data = (await response.json()) as { error?: string; hasClientSecret?: boolean };
      if (!response.ok) {
        setError(data.error || "Could not save Google Drive settings.");
        return;
      }
      setClientSecret("");
      setHasClientSecret(Boolean(data.hasClientSecret));
      setNotice("Google Drive settings saved.");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function startConnect(connectionId?: string) {
    setError("");
    setNotice("");
    const query = connectionId ? `?connectionId=${encodeURIComponent(connectionId)}` : "";
    const response = await fetch(`/api/admin/google/connect${query}`);
    const data = (await response.json()) as { error?: string; url?: string };
    if (!response.ok || !data.url) {
      setError(data.error || "Could not start Google sign-in.");
      return;
    }
    window.location.href = data.url;
  }

  async function disconnect(connection: Connection) {
    setPending(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/google/connections/${connection.id}`, { method: "DELETE" });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error || "Could not disconnect this Google account.");
        return;
      }
      setConnections((current) => current.filter((item) => item.id !== connection.id));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPending(false);
    }
  }

  async function chooseFolder(connection: Connection) {
    setError("");
    try {
      const folder = await pickDriveFolder(connection.id);
      if (!folder) return;
      const response = await fetch(`/api/admin/google/connections/${connection.id}/folder`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ folderId: folder.id, folderName: folder.name }),
      });
      const data = (await response.json()) as { error?: string; connection?: Connection };
      if (!response.ok || !data.connection) {
        setError(data.error || "Could not save this folder.");
        return;
      }
      setConnections((current) =>
        current.map((item) => (item.id === connection.id ? data.connection as Connection : item)),
      );
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not open Google Drive.");
    }
  }

  return (
    <section>
      <h1 className="font-serif text-5xl tracking-tight">Google Drive</h1>
      <p className="mt-3 max-w-2xl text-lg text-neutral-500">
        Connect Google accounts, choose a destination folder, and assign them to accounts. Drive access is limited to files this app creates and folders you pick.
      </p>

      {notice ? <p className="mt-4 text-sm text-neutral-700">{notice}</p> : null}
      {error ? <p className="mt-4 text-sm text-red-700">{error}</p> : null}

      <form
        className="mt-6 grid gap-3 rounded-2xl border border-neutral-200 bg-white p-5 sm:grid-cols-2"
        onSubmit={(event) => {
          event.preventDefault();
          void saveSettings();
        }}
      >
        <label className="block text-sm">
          <span className="font-medium">Client ID</span>
          <input className={`${fieldClass} mt-1`} value={clientId} onChange={(event) => setClientId(event.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Client secret</span>
          <input
            className={`${fieldClass} mt-1`}
            type="password"
            value={clientSecret}
            placeholder={hasClientSecret ? "Saved. Enter a new secret to replace it." : "Client secret"}
            onChange={(event) => setClientSecret(event.target.value)}
            autoComplete="off"
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Picker API key</span>
          <input className={`${fieldClass} mt-1`} value={pickerApiKey} onChange={(event) => setPickerApiKey(event.target.value)} />
        </label>
        <label className="block text-sm">
          <span className="font-medium">Cloud project number</span>
          <input className={`${fieldClass} mt-1`} value={appId} onChange={(event) => setAppId(event.target.value)} />
        </label>
        <div className="sm:col-span-2">
          <p className="text-xs text-neutral-500">Redirect URI</p>
          <p className="mt-1 break-all text-sm">{redirectUri || "Loading…"}</p>
        </div>
        <div>
          <button className="rounded-lg bg-neutral-900 px-4 py-2 text-sm font-medium text-white disabled:opacity-60" type="submit" disabled={pending}>
            Save settings
          </button>
        </div>
      </form>

      <div className="mt-8 flex items-center justify-between">
        <h3 className="text-lg font-semibold">Connected accounts</h3>
        <button className={bordered} type="button" onClick={() => void startConnect()}>
          Connect
        </button>
      </div>
      {connections.length === 0 ? (
        <p className="mt-3 text-sm text-neutral-500">No Google account is connected.</p>
      ) : (
        <ul className="mt-3 space-y-3">
          {connections.map((connection) => (
            <li key={connection.id} className="flex flex-col gap-3 rounded-2xl border border-neutral-200 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium">{connection.email}</p>
                <p className="mt-1 text-sm text-neutral-500">
                  {connection.folderName || "No destination folder"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button className={bordered} type="button" onClick={() => void chooseFolder(connection)}>
                  Choose folder
                </button>
                <button className={bordered} type="button" onClick={() => void startConnect(connection.id)}>
                  Switch
                </button>
                <button className={bordered} type="button" disabled={pending} onClick={() => void disconnect(connection)}>
                  Disconnect
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
