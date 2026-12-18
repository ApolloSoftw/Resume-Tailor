const signOutButton = document.querySelector("#sign-out");
const avatar = document.querySelector("#avatar");
const openSheetButton = document.querySelector("#open-sheet");
const sheetError = document.querySelector("#sheet-error");
const loadError = document.querySelector("#load-error");
const dateInput = document.querySelector("#date");
const jobLink = document.querySelector("#job-link");
const jobCount = document.querySelector("#job-count");
const prevButton = document.querySelector("#prev");
const nextButton = document.querySelector("#next");
const goButton = document.querySelector("#go");
const personal = document.querySelector("#personal");
const work = document.querySelector("#work");
const education = document.querySelector("#education");
const generateButton = document.querySelector("#generate");
const resumeButton = document.querySelector("#resume");
const coverButton = document.querySelector("#cover");
const generateError = document.querySelector("#generate-error");
const questionInput = document.querySelector("#question");
const answerButton = document.querySelector("#answer-generate");
const answerError = document.querySelector("#answer-error");
const answerInput = document.querySelector("#answer");
const copyAnswerButton = document.querySelector("#copy-answer");
const statusInput = document.querySelector("#status");
const reasonInput = document.querySelector("#reason");
const saveButton = document.querySelector("#save");
const saveNote = document.querySelector("#save-note");
const copiedNote = document.querySelector("#copied");

let session = { server: DEFAULT_SERVER, token: "" };
let profiles = [];
let jobs = [];
let date = "";
let jobIndex = 0;
let busy = false;

function show(element, visible) {
  element.hidden = !visible;
}

function setError(element, message) {
  element.textContent = message || "";
  show(element, Boolean(message));
}

function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "B";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function datedJobs() {
  return jobs.filter((job) => job.date === date);
}

function currentJob() {
  const dated = datedJobs();
  if (dated.length === 0) return null;
  return dated[Math.min(jobIndex, dated.length - 1)];
}

function currentProfile() {
  const job = currentJob();
  return profiles.find((profile) => profile.id === job?.profileId) || profiles[0] || null;
}

function hasResume(job) {
  const link = job?.resumeLink?.trim() || "";
  return link !== "" && link.toLowerCase() !== "none";
}

function hasCoverLetter(job) {
  const link = job?.coverLetterLink?.trim() || "";
  return link !== "" && link.toLowerCase() !== "none";
}

async function copyText(value) {
  const text = String(value || "").trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    show(copiedNote, true);
    setTimeout(() => show(copiedNote, false), 1200);
  } catch {
    show(copiedNote, false);
  }
}

function detailButton(label, display, copyValue) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "detail";
  const name = document.createElement("span");
  name.textContent = label;
  const value = document.createElement("span");
  value.textContent = display || "—";
  button.append(name, value);
  button.addEventListener("click", () => void copyText(copyValue));
  return button;
}

function cellButton(value) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cell";
  button.textContent = value || "—";
  button.addEventListener("click", () => void copyText(value));
  return button;
}

function renderRows(target, rows, empty) {
  target.replaceChildren();
  if (rows.length === 0) {
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent = empty;
    target.append(note);
    return;
  }
  const table = document.createElement("div");
  table.className = "table";
  for (const values of rows) {
    const row = document.createElement("div");
    row.className = "row";
    for (const value of values) row.append(cellButton(value));
    table.append(row);
  }
  target.append(table);
}

function render() {
  const dated = datedJobs();
  if (jobIndex >= dated.length) jobIndex = Math.max(0, dated.length - 1);
  const job = currentJob();
  const profile = currentProfile();
  const pending = job?.status === "pending";
  jobCount.textContent = `${dated.length === 0 ? 0 : jobIndex + 1}/${dated.length}`;
  jobLink.value = job?.link || "";
  prevButton.disabled = jobIndex <= 0;
  nextButton.disabled = dated.length === 0 || jobIndex >= dated.length - 1;
  goButton.disabled = !job?.link;
  openSheetButton.disabled = !profile?.id || busy;

  personal.replaceChildren();
  if (!profile) {
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent = "No profile is held by this account.";
    personal.append(note);
  } else {
    personal.append(
      detailButton("Full name", profile.name, profile.name),
      detailButton("Email", profile.email, profile.email),
      detailButton("Password", profile.password ? "••••••••" : "", profile.password),
      detailButton("Phone", profile.phone, profile.phone),
      detailButton("Age", profile.age == null ? "" : String(profile.age), profile.age == null ? "" : String(profile.age)),
      detailButton("Address", profile.address, profile.address),
      detailButton("LinkedIn profile", profile.linkedinUrl, profile.linkedinUrl),
    );
  }

  renderRows(
    work,
    (profile?.workHistory || []).map((item) => [item.role, item.company, item.location, item.startDate, item.endDate]),
    "No work history yet.",
  );
  renderRows(
    education,
    (profile?.education || []).map((item) => [item.university, item.degree, item.major, item.startDate, item.endDate]),
    "No education yet.",
  );

  const resumeReady = hasResume(job);
  const letterReady = hasCoverLetter(job);
  generateButton.disabled = !job || !pending || (resumeReady && letterReady) || busy;
  resumeButton.disabled = !resumeReady || busy;
  coverButton.disabled = !letterReady || busy;
  answerButton.disabled = !job || busy;
  statusInput.value = job?.status || "pending";
  statusInput.disabled = !pending || busy;
  reasonInput.hidden = statusInput.value !== "failed";
  reasonInput.value = job?.reason || "";
  reasonInput.disabled = !pending || busy;
  saveButton.disabled = !job || !pending || busy;
}

async function download(path, fallback) {
  const response = await fetch(`${session.server}${path}`, {
    headers: { Authorization: `Bearer ${session.token}` },
  });
  if (response.status === 401) {
    await saveSession({ server: session.server, token: "" });
    location.href = "login.html";
    throw new Error("Sign in again.");
  }
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Could not download this file.");
  }
  const blob = await response.blob();
  const header = response.headers.get("Content-Disposition") || "";
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header)?.[1];
  const quoted = /filename="([^"]+)"/i.exec(header)?.[1];
  const filename = encoded ? decodeURIComponent(encoded) : quoted || fallback;
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

async function loadWorkspace() {
  const data = await api(session, "/api/bid/workspace");
  profiles = Array.isArray(data.profiles) ? data.profiles : [];
  jobs = Array.isArray(data.jobs) ? data.jobs : [];
  date = dateInput.value || data.today;
  dateInput.value = date;
  const pending = datedJobs().findIndex((job) => job.status === "pending");
  jobIndex = pending < 0 ? 0 : pending;
  render();
}

loadSession().then(async (stored) => {
  session = stored;
  if (!session.token) {
    location.replace("login.html");
    return;
  }
  if (sessionRole(session.token) !== "BID") {
    location.replace("login.html");
    return;
  }
  await chrome.sidePanel.setOptions({ path: "bid.html", enabled: true });
  const name = sessionName(session.token);
  avatar.textContent = initials(name);
  avatar.title = name;
  try {
    await loadWorkspace();
  } catch (error) {
    setError(loadError, error instanceof Error ? error.message : "Could not load bid applications.");
  }
});

signOutButton.addEventListener("click", async () => {
  const current = session;
  await saveSession({ server: current.server, token: "" });
  if (current.token) {
    await fetch(`${current.server}/api/auth/logout`, {
      method: "POST",
      headers: { Authorization: `Bearer ${current.token}` },
    }).catch(() => undefined);
  }
  location.href = "login.html";
});

dateInput.addEventListener("change", () => {
  date = dateInput.value;
  const dated = datedJobs();
  const pending = dated.findIndex((job) => job.status === "pending");
  jobIndex = pending < 0 ? 0 : pending;
  setError(generateError, "");
  saveNote.textContent = "";
  render();
});

prevButton.addEventListener("click", () => {
  if (jobIndex > 0) jobIndex -= 1;
  render();
});

nextButton.addEventListener("click", () => {
  if (jobIndex < datedJobs().length - 1) jobIndex += 1;
  render();
});

goButton.addEventListener("click", () => {
  const link = currentJob()?.link?.trim() || "";
  try {
    const url = new URL(link);
    if (url.protocol === "http:" || url.protocol === "https:") window.open(url.toString(), "_blank", "noopener,noreferrer");
  } catch {
    return;
  }
});

statusInput.addEventListener("change", () => {
  reasonInput.hidden = statusInput.value !== "failed";
});

generateButton.addEventListener("click", async () => {
  const job = currentJob();
  if (!job || busy) return;
  busy = true;
  generateButton.textContent = "Generating…";
  setError(generateError, "");
  render();
  try {
    const response = await fetch(`${session.server}/api/bid/results/${job.id}/resume`, {
      method: "POST",
      headers: { Authorization: `Bearer ${session.token}` },
    });
    const data = await response.json().catch(() => ({}));
    if (response.status === 401) {
      await saveSession({ server: session.server, token: "" });
      location.href = "login.html";
      return;
    }
    if (data.resumeLink || data.coverLetterLink) {
      jobs = jobs.map((item) =>
        item.id === job.id
          ? {
              ...item,
              resumeLink: data.resumeLink || item.resumeLink,
              coverLetterLink: data.coverLetterLink || item.coverLetterLink,
            }
          : item,
      );
    }
    if (!response.ok || !data.resumeLink) {
      setError(generateError, data.error || "Could not generate this resume.");
    } else if (!data.coverLetterLink) {
      setError(generateError, data.error || "Could not generate the cover letter.");
    }
  } catch (error) {
    setError(generateError, error instanceof Error ? error.message : "Could not generate this resume.");
  } finally {
    busy = false;
    generateButton.textContent = "Generate";
    render();
  }
});

resumeButton.addEventListener("click", async () => {
  const job = currentJob();
  const profile = currentProfile();
  if (!job || busy) return;
  busy = true;
  resumeButton.textContent = "Downloading…";
  setError(generateError, "");
  render();
  try {
    await download(`/api/bid/results/${job.id}/resume/pdf`, `${profile?.name || "Resume"}-Resume.pdf`);
  } catch (error) {
    setError(generateError, error instanceof Error ? error.message : "Could not download this resume.");
  } finally {
    busy = false;
    resumeButton.textContent = "Resume";
    render();
  }
});

coverButton.addEventListener("click", async () => {
  const job = currentJob();
  const profile = currentProfile();
  if (!job || busy) return;
  busy = true;
  coverButton.textContent = "Downloading…";
  setError(generateError, "");
  render();
  try {
    await download(`/api/bid/results/${job.id}/cover-letter`, `${profile?.name || "Cover"}-Cover-Letter.pdf`);
  } catch (error) {
    setError(generateError, error instanceof Error ? error.message : "Could not download this cover letter.");
  } finally {
    busy = false;
    coverButton.textContent = "Cover letter";
    render();
  }
});

answerButton.addEventListener("click", async () => {
  const job = currentJob();
  const question = questionInput.value.trim();
  if (!job || busy) return;
  if (!question) {
    setError(answerError, "Enter a question.");
    return;
  }
  busy = true;
  answerButton.textContent = "Generating…";
  setError(answerError, "");
  render();
  try {
    const data = await api(session, `/api/bid/results/${job.id}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question }),
    });
    answerInput.value = data.answer || "";
  } catch (error) {
    setError(answerError, error instanceof Error ? error.message : "Could not generate an answer.");
  } finally {
    busy = false;
    answerButton.textContent = "Generate answer";
    render();
  }
});

copyAnswerButton.addEventListener("click", () => void copyText(answerInput.value));

saveButton.addEventListener("click", async () => {
  const job = currentJob();
  if (!job || job.status !== "pending" || busy) return;
  busy = true;
  saveButton.textContent = "Saving…";
  saveNote.textContent = "";
  render();
  const status = statusInput.value;
  const reason = status === "failed" ? reasonInput.value.trim() : "";
  try {
    const data = await api(session, `/api/bid/results/${job.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status, reason }),
    });
    jobs = jobs.map((item) =>
      item.id === job.id ? { ...item, status, reason, date: data.date || item.date } : item,
    );
    saveNote.textContent = "Saved";
  } catch (error) {
    saveNote.textContent = error instanceof Error ? error.message : "Could not save this bid result.";
  } finally {
    busy = false;
    saveButton.textContent = "Save";
    render();
  }
});

openSheetButton.addEventListener("click", async () => {
  const profile = currentProfile();
  if (!profile?.id || busy) return;
  setError(sheetError, "");
  openSheetButton.disabled = true;
  openSheetButton.textContent = "Opening…";
  const popup = window.open("about:blank", "_blank");
  try {
    const data = await api(session, `/api/bid/profiles/${profile.id}/sheet`);
    if (!data.url) throw new Error("Could not open this Google Sheet.");
    if (popup) popup.location.href = data.url;
    else window.open(data.url, "_blank", "noopener,noreferrer");
  } catch (error) {
    popup?.close();
    setError(sheetError, error instanceof Error ? error.message : "Could not open this Google Sheet.");
  } finally {
    openSheetButton.textContent = "Google sheet";
    render();
  }
});
