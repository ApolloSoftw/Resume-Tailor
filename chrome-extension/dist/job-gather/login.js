const form = document.querySelector("#login-form");
const serverInput = document.querySelector("#server");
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
    await chrome.sidePanel.setOptions({ path: "check.html", enabled: true });
    location.replace("check.html");
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  submitButton.disabled = true;
  submitButton.textContent = "Signing in…";
  const server = serverInput.value.trim().replace(/\/$/, "");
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
        role: "JOB_GATHER",
      }),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.token) {
      showError(data.error || "Unable to sign in.");
      return;
    }
    await saveSession({ server, token: data.token });
    location.href = "check.html";
  } catch {
    showError("Cannot reach the Job Gather app. Check the app address, then try again.");
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = "Enter Job Gather";
  }
});
