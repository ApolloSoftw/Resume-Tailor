const DEFAULT_SERVER = "http://localhost:3000";

async function loadSession() {
  const stored = await chrome.storage.local.get(["server", "token"]);
  return {
    server: String(stored.server || DEFAULT_SERVER).replace(/\/$/, ""),
    token: stored.token || "",
  };
}

async function saveSession(session) {
  await chrome.storage.local.set({
    server: session.server,
    token: session.token,
  });
  await chrome.sidePanel.setOptions({
    path: session.token ? "check.html" : "login.html",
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
