const form = document.querySelector("#login-form");
const serverInput = document.querySelector("#server");
const roleInput = document.querySelector("#role");
const emailInput = document.querySelector("#email");
const passwordInput = document.querySelector("#password");
const errorNote = document.querySelector("#error");
const submitButton = document.querySelector("#submit");

function showError(message) {
  errorNote.textContent = message;
  errorNote.hidden = !message;
}

loadSession().then(async (session) => {
  serverInput.value = session.server;
  if (session.token) {
    const path = homePath(session.token);
    await chrome.sidePanel.setOptions({ path, enabled: true });
    location.replace(path);
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  submitButton.disabled = true;
  submitButton.textContent = "Signing in…";
  const server = serverInput.value.trim().replace(/\/$/, "");
  const role = roleInput.value === "BID" ? "BID" : "JOB_GATHER";
  try {
    const response = await fetch(`${server}/api/auth/login`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Apollo-Client": "extension",
      },
      body: JSON.stringify({
        email: emailInput.value.trim(),
        password: passwordInput.value,
        role,
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token) {
      showError(data.error || "Unable to sign in.");
      return;
    }
    await saveSession({ server, token: data.token });
    location.href = homePath(data.token);
  } catch {
    showError("Cannot reach the app. Check the app address, then try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Sign in";
  }
});
