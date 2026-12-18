const DEFAULT_SERVER = "https://resume.apollosoftw.com";
const LEGACY_SERVERS = new Set(["http://localhost:3000", "http://127.0.0.1:3000"]);

async function loadSession() {
  const stored = await chrome.storage.local.get(["server", "token", "serverMigrated"]);
  let saved = String(stored.server || "").replace(/\/$/, "");
  let token = stored.token || "";
  if (!stored.serverMigrated && (!saved || LEGACY_SERVERS.has(saved))) {
    saved = DEFAULT_SERVER;
    token = "";
    await chrome.storage.local.set({ server: saved, token, serverMigrated: true });
  } else if (!stored.serverMigrated) {
    await chrome.storage.local.set({ serverMigrated: true });
  }
  return {
    server: saved || DEFAULT_SERVER,
    token,
  };
}

function sessionRole(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const data = JSON.parse(atob(payload));
    return data.role === "BID" ? "BID" : "JOB_GATHER";
  } catch {
    return "JOB_GATHER";
  }
}

function homePath(token) {
  if (!token) return "login.html";
  return sessionRole(token) === "BID" ? "bid.html" : "check.html";
}

async function saveSession(session) {
  await chrome.storage.local.set({
    server: session.server,
    token: session.token,
  });
  await chrome.sidePanel.setOptions({
    path: homePath(session.token),
    enabled: true,
  });
}

function sessionName(token) {
  try {
    const payload = token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const data = JSON.parse(atob(payload));
    return data.name || data.email || "User";
  } catch {
    return "User";
  }
}

async function api(session, path, options = {}) {
  const headers = { ...(options.headers || {}) };
  if (session.token) headers.Authorization = `Bearer ${session.token}`;
  const response = await fetch(`${session.server}${path}`, { ...options, headers });
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    await saveSession({ server: session.server, token: "" });
    location.href = "login.html";
    throw new Error(data.error || "Sign in again.");
  }
  if (!response.ok) throw new Error(data.error || "Request failed.");
  return data;
}
