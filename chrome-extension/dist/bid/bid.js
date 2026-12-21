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
const resumeButton = document.querySelector("#resume-file");
const coverButton = document.querySelector("#cover");
const generateError = document.querySelector("#generate-error");
const questionInput = document.querySelector("#question");
const answerButton = document.querySelector("#answer-generate");
const answerError = document.querySelector("#answer-error");
const chat = document.querySelector("#chat");
const tabButtons = {
  resume: document.querySelector("#tab-resume"),
  history: document.querySelector("#tab-history"),
  questions: document.querySelector("#tab-questions"),
};
const panels = {
  personal: document.querySelector("#resume"),
  work: document.querySelector("#history"),
  education: document.querySelector("#panel-education"),
  resume: document.querySelector("#panel-resume"),
  questions: document.querySelector("#questions"),
  result: document.querySelector("#panel-result"),
};
const statusInput = document.querySelector("#status");
const statusLabel = document.querySelector("#status-label");
const reasonInput = document.querySelector("#reason");
const saveButton = document.querySelector("#save");
const saveNote = document.querySelector("#save-note");
const copiedNote = document.querySelector("#copied");
const sectionToggles = {
  work: document.querySelector("#toggle-work"),
  education: document.querySelector("#toggle-education"),
};
const sectionBodies = {
  work,
  education,
};
const sectionLabels = {
  work: "work history",
  education: "education",
};
const openSections = { work: true, education: true };
const eyeIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12Z" /><circle cx="12" cy="12" r="2.5" /></svg>`;
const eyeOffIcon = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 3 21 21" /><path d="M10.6 10.6a2.5 2.5 0 0 0 3.5 3.5" /><path d="M9.9 5.2A10.8 10.8 0 0 1 12 5c6 0 10 7 10 7a18 18 0 0 1-3.2 4.2" /><path d="M6.1 6.1C3.5 7.8 2 12 2 12s4 7 10 7a10.6 10.6 0 0 0 4.1-.8" /></svg>`;
let session = { server: DEFAULT_SERVER, token: "" };
let profiles = [];
let jobs = [];
let date = "";
let jobIndex = 0;
let busy = false;
let tab = "resume";
let chatItems = [];
let chatJobId = "";
let shownJobId = "";
let copiedTimer = 0;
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

function linkedinLabel(url) {
  return String(url || "").replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

function showCopied(event) {
  copiedNote.style.left = `${event.clientX}px`;
  copiedNote.style.top = `${Math.max(24, event.clientY - 12)}px`;
  show(copiedNote, true);
  window.clearTimeout(copiedTimer);
  copiedTimer = window.setTimeout(() => show(copiedNote, false), 1200);
}

async function copyText(value, event) {
  const text = String(value || "").trim();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    if (event) showCopied(event);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.setAttribute("readonly", "");
    area.style.position = "fixed";
    area.style.left = "-9999px";
    document.body.append(area);
    area.select();
    const copied = document.execCommand("copy");
    area.remove();
    if (copied && event) showCopied(event);
    else show(copiedNote, false);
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
  button.addEventListener("click", (event) => void copyText(copyValue, event));
  return button;
}

function cellButton(value) {
  const button = document.createElement("button");
  button.type = "button";
  button.className = "cell";
  button.textContent = value || "—";
  button.addEventListener("click", (event) => void copyText(value, event));
  return button;
}

function renderHistory(target, headings, rows, empty) {
  target.replaceChildren();
  if (rows.length === 0) {
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent = empty;
    target.append(note);
    return;
  }
  const list = document.createElement("div");
  list.className = "history";
  for (const values of rows) {
    const item = document.createElement("div");
    item.className = "history-item";
    values.forEach((value, index) => {
      item.append(detailButton(headings[index], value, value));
    });
    list.append(item);
  }
  target.append(list);
}

function bidStatusLabel(status) {
  if (status === "scheduled_interview") return "Scheduled interview";
  if (status === "success") return "Success";
  if (status === "failed") return "Failed";
  if (status === "expired") return "Expired";
  return "Pending";
}

function sectionFromHash() {
  const value = location.hash.replace(/^#/, "");
  return value === "history" || value === "questions" ? value : "resume";
}

function renderTabs() {
  for (const [key, link] of Object.entries(tabButtons)) {
    const active = tab === key;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  show(panels.personal, tab === "resume");
  show(panels.resume, tab === "resume");
  show(panels.result, tab === "resume");
  show(panels.work, tab === "history");
  show(panels.education, tab === "history");
  show(panels.questions, tab === "questions");
  renderSectionToggles();
}

function renderSectionToggles() {
  for (const key of Object.keys(openSections)) {
    const open = openSections[key];
    const button = sectionToggles[key];
    button.innerHTML = open ? eyeOffIcon : eyeIcon;
    button.setAttribute("aria-expanded", open ? "true" : "false");
    button.setAttribute("aria-label", `${open ? "Hide" : "Show"} ${sectionLabels[key]}`);
    show(sectionBodies[key], open);
  }
}

function renderChat() {
  chat.replaceChildren();
  if (chatItems.length === 0) {
    const note = document.createElement("p");
    note.className = "empty";
    note.textContent = "Paste one or more questions, then send them.";
    chat.append(note);
    return;
  }
  for (const item of chatItems) {
    const question = document.createElement("p");
    question.className = "bubble question";
    question.textContent = item.question;
    const answer = document.createElement("button");
    answer.type = "button";
    answer.className = "bubble answer";
    answer.textContent = item.answer;
    answer.title = "Copy answer";
    answer.addEventListener("click", (event) => void copyText(item.answer, event));
    chat.append(question, answer);
  }
  chat.scrollTop = chat.scrollHeight;
}

async function loadChat(jobId) {
  if (!jobId) {
    chatItems = [];
    chatJobId = "";
    renderChat();
    return;
  }
  if (chatJobId === jobId) {
    renderChat();
    return;
  }
  chatJobId = jobId;
  chatItems = [];
  renderChat();
  try {
    const data = await api(session, `/api/bid/results/${jobId}/answer`);
    if (chatJobId !== jobId) return;
    chatItems = Array.isArray(data.answers) ? data.answers : [];
    renderChat();
  } catch {
    if (chatJobId === jobId) renderChat();
  }
}

function render() {
  const dated = datedJobs();
  if (jobIndex >= dated.length) jobIndex = Math.max(0, dated.length - 1);
  const job = currentJob();
  const profile = currentProfile();
  const pending = job?.status === "pending";
  const banned = Boolean(job?.bannedCompany);
  const jobChanged = (job?.id || "") !== shownJobId;
  if (jobChanged) shownJobId = job?.id || "";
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
      detailButton(
        "LinkedIn profile",
        profile.linkedinUrl ? linkedinLabel(profile.linkedinUrl) : "",
        profile.linkedinUrl,
      ),
    );
  }

  renderHistory(
    work,
    ["Role", "Company", "Location", "Start date", "End date"],
    (profile?.workHistory || []).map((item) => [item.role, item.company, item.location, item.startDate, item.endDate]),
    "No work history yet.",
  );
  renderHistory(
    education,
    ["University name", "Degree", "Major", "Start date", "End date"],
    (profile?.education || []).map((item) => [item.university, item.degree, item.major, item.startDate, item.endDate]),
    "No education yet.",
  );
  renderTabs();
  if (jobChanged) {
    questionInput.value = "";
    void loadChat(job?.id || "");
  } else {
    renderChat();
  }

  const resumeReady = hasResume(job);
  const letterReady = hasCoverLetter(job);
  generateButton.disabled = !job || !pending || (resumeReady && letterReady) || busy;
  resumeButton.disabled = !resumeReady || busy;
  coverButton.disabled = !letterReady || busy;
  answerButton.disabled = !job || busy;
  if (jobChanged || !pending) {
    const nextStatus = job?.status || "pending";
    const scheduledOption = statusInput.querySelector('option[value="scheduled_interview"]');
    if (nextStatus === "scheduled_interview") {
      if (!scheduledOption) {
        const option = document.createElement("option");
        option.value = "scheduled_interview";
        option.textContent = "Scheduled interview";
        statusInput.append(option);
      }
    } else if (scheduledOption) {
      scheduledOption.remove();
    }
    statusInput.value = nextStatus;
    reasonInput.value = job?.reason || "";
  }
  const lockedStatus = Boolean(job) && (!pending || banned);
  statusInput.hidden = lockedStatus;
  statusInput.disabled = !pending || banned || busy;
  statusLabel.hidden = !lockedStatus;
  statusLabel.textContent = lockedStatus ? bidStatusLabel(job.status) : "";
  reasonInput.hidden = (lockedStatus ? job.status : statusInput.value) !== "failed";
  reasonInput.disabled = !pending || banned || busy;
  if (lockedStatus) reasonInput.readOnly = true;
  else reasonInput.readOnly = false;
  saveButton.disabled = !job || !pending || banned || busy;
  if (banned) saveNote.textContent = `${(job.company || "").trim() || "This company"} is banned for job applications.`;
  else if (jobChanged) saveNote.textContent = "";
}

async function chooseSaveFile(suggestedName) {
  if (!window.showSaveFilePicker) return null;
  try {
    return await window.showSaveFilePicker({
      suggestedName,
      types: [{ description: "PDF", accept: { "application/pdf": [".pdf"] } }],
    });
  } catch (error) {
    if (error && error.name === "AbortError") return "cancelled";
    return null;
  }
}

async function download(path, fallback, handle) {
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
  if (handle) {
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    return;
  }
  const picked = await chooseSaveFile(filename);
  if (picked === "cancelled") return;
  if (picked) {
    const writable = await picked.createWritable();
    await writable.write(blob);
    await writable.close();
    return;
  }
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
  render();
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
  const picked = await chooseSaveFile(`${profile?.name || "Resume"}-Resume.pdf`);
  if (picked === "cancelled") return;
  busy = true;
  resumeButton.textContent = "Downloading…";
  setError(generateError, "");
  render();
  try {
    await download(`/api/bid/results/${job.id}/resume/pdf`, `${profile?.name || "Resume"}-Resume.pdf`, picked);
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
  const picked = await chooseSaveFile(`${profile?.name || "Cover"}-Cover-Letter.pdf`);
  if (picked === "cancelled") return;
  busy = true;
  coverButton.textContent = "Downloading…";
  setError(generateError, "");
  render();
  try {
    await download(`/api/bid/results/${job.id}/cover-letter`, `${profile?.name || "Cover"}-Cover-Letter.pdf`, picked);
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
  answerButton.textContent = "Sending…";
  setError(answerError, "");
  render();
  try {
    const data = await api(session, `/api/bid/results/${job.id}/answer`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: question }),
    });
    const saved = Array.isArray(data.answers) ? data.answers : [];
    chatItems = [...chatItems, ...saved];
    chatJobId = job.id;
    questionInput.value = "";
    renderChat();
  } catch (error) {
    setError(answerError, error instanceof Error ? error.message : "Could not generate an answer.");
  } finally {
    busy = false;
    answerButton.textContent = "Send";
    render();
  }
});

window.addEventListener("hashchange", () => {
  tab = sectionFromHash();
  renderTabs();
});
tab = sectionFromHash();

for (const key of Object.keys(sectionToggles)) {
  sectionToggles[key].addEventListener("click", () => {
    openSections[key] = !openSections[key];
    renderSectionToggles();
  });
}

renderTabs();
renderChat();

saveButton.addEventListener("click", async () => {
  const job = currentJob();
  const status = statusInput.value;
  if (!job || job.status !== "pending" || job.bannedCompany || busy) return;
  if (status !== "pending" && status !== "success" && status !== "failed" && status !== "expired") return;
  const reason = status === "failed" ? reasonInput.value.trim() : "";
  busy = true;
  saveButton.textContent = "Saving…";
  saveNote.textContent = "";
  render();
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
