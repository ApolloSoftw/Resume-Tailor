const signOutButton = document.querySelector("#sign-out");
const avatar = document.querySelector("#avatar");
const jobLink = document.querySelector("#job-link");
const checkButton = document.querySelector("#check");
const addButton = document.querySelector("#add");
const duplicateNote = document.querySelector("#duplicate");
const errorNote = document.querySelector("#error");
const notice = document.querySelector("#notice");
const noticeText = document.querySelector("#notice-text");
const noticeOk = document.querySelector("#notice-ok");
const sheetNote = document.querySelector("#sheet-note");
const sheetErrorRow = document.querySelector("#sheet-error-row");
const sheetError = document.querySelector("#sheet-error");
const retryButton = document.querySelector("#retry");
const openSheetButton = document.querySelector("#open-sheet");
const openSheetError = document.querySelector("#open-sheet-error");
const checkForm = document.querySelector("#check-form");

const fields = {
  company: document.querySelector("#company"),
  role: document.querySelector("#role"),
  application: document.querySelector("#application"),
  stack: document.querySelector("#stack"),
  remote: document.querySelector("#remote"),
  clearance: document.querySelector("#clearance"),
};

let session = { server: DEFAULT_SERVER, token: "" };
let result = null;
let savedJobId = "";

function show(element, visible) {
  element.hidden = !visible;
}

function showError(message) {
  errorNote.textContent = message;
  show(errorNote, Boolean(message));
}

function missingJobField(value) {
  const text = (value || "").trim();
  return !text || text === "—" || text.toLowerCase() === "untitled job";
}

function missingAddFields(data) {
  const missing = [];
  if (missingJobField(data?.company)) missing.push("company name");
  if (missingJobField(data?.role || data?.title)) missing.push("role");
  if (!employerLinkValue(data?.originalUrl || "")) missing.push("company application link");
  return missing;
}

function jobAddBlockedMessage(missing) {
  const list = missing.length === 1 ? missing[0] : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
  const verb = missing.length === 1 ? "was" : "were";
  return `This job was not added because the ${list} ${verb} not obtained correctly.`;
}

function bannedCompanyMessage(company) {
  const name = (company || "").trim() || "This company";
  return `This job was not added because ${name} is a banned company.`;
}

function showNotice(message) {
  noticeText.textContent = message;
  show(notice, true);
  noticeOk.focus();
}

function hideNotice() {
  show(notice, false);
}

function setText(element, value) {
  const text = value || "—";
  element.textContent = text;
  element.title = value || "";
}

function initials(name) {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function missingName(value) {
  const text = (value || "").trim();
  return !text || text === "—" || text === "Untitled job";
}

function markManual(element, manual) {
  element.parentElement?.classList.toggle("manual", manual);
}

function manualInput(element, placeholder, apply) {
  element.replaceChildren();
  element.title = "";
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = placeholder;
  input.addEventListener("keydown", (event) => {
    if (event.key === "Enter") event.preventDefault();
  });
  input.addEventListener("input", () => {
    if (result) apply(input.value);
  });
  element.append(input);
  markManual(element, true);
}

function employerLinkValue(value) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const platform = ["linkedin.com", "jobright.ai", "indeed.com", "glassdoor.com", "ziprecruiter.com", "dice.com"].some(
      (suffix) => host === suffix || host.endsWith(`.${suffix}`),
    );
    if ((parsed.protocol !== "http:" && parsed.protocol !== "https:") || platform) return "";
    return trimmed;
  } catch {
    return "";
  }
}

function renderResult(data) {
  result = data;
  show(duplicateNote, Boolean(data?.duplicate));
  if (data && missingName(data.company)) {
    manualInput(fields.company, "Company name", (value) => {
      result.company = value.trim();
      result.bannedCompany = false;
    });
  } else {
    markManual(fields.company, false);
    setText(fields.company, data?.company);
  }
  if (data && missingName(data.role || data.title)) {
    manualInput(fields.role, "Role", (value) => {
      result.role = value.trim();
      result.title = result.role;
    });
  } else {
    markManual(fields.role, false);
    setText(fields.role, data?.role || data?.title);
  }
  fields.application.replaceChildren();
  if (data?.originalUrl && employerLinkValue(data.originalUrl)) {
    markManual(fields.application, false);
    const link = document.createElement("a");
    link.href = data.originalUrl;
    link.target = "_blank";
    link.rel = "noreferrer";
    link.title = data.originalUrl;
    link.textContent = data.originalUrl;
    fields.application.append(link);
  } else if (data) {
    manualInput(fields.application, "https://company.com/jobs/123", (value) => {
      result.originalUrl = employerLinkValue(value);
    });
  } else {
    markManual(fields.application, false);
    fields.application.textContent = "—";
    fields.application.title = "";
  }
  fields.stack.replaceChildren();
  if (data?.techStack?.length) {
    fields.stack.title = data.techStack.join(", ");
    for (const item of data.techStack) {
      const pill = document.createElement("span");
      pill.className = "pill";
      pill.textContent = item;
      fields.stack.append(pill);
    }
  } else {
    fields.stack.title = "";
    fields.stack.textContent = data ? "None detected" : "—";
  }
  setText(fields.remote, data?.remote);
  setText(fields.clearance, data?.securityClearance);
  addButton.disabled = !data;
  addButton.textContent = "Add";
}

function detectSelectedJob() {
  const host = location.hostname.replace(/^www\./, "").toLowerCase();
  const linkedin = host === "linkedin.com" || host.endsWith(".linkedin.com");
  const jobright = host === "jobright.ai" || host.endsWith(".jobright.ai");
  if (!linkedin && !jobright) return { url: "", originalJobPost: "", company: "", role: "" };

  const absolute = (href) => {
    try {
      const url = new URL(href, location.href);
      url.hash = "";
      return url.toString();
    } catch {
      return "";
    }
  };

  let platformUrl = "";
  if (linkedin) {
    const page = new URL(location.href);
    const current = page.searchParams.get("currentJobId");
    if (current && /^\d{5,}$/.test(current)) platformUrl = `https://www.linkedin.com/jobs/view/${current}/`;
    const view = page.pathname.match(/\/jobs\/view\/(?:.*-)?(\d{6,})\/?$/);
    if (!platformUrl && view) platformUrl = `https://www.linkedin.com/jobs/view/${view[1]}/`;
  }

  if (jobright && !platformUrl) {
    const info = location.pathname.match(/\/jobs\/info\/([a-f0-9]{12,})/i);
    if (info) platformUrl = `https://jobright.ai/jobs/info/${info[1]}`;
  }

  const jobFromNode = (node) => {
    let current = node;
    for (let depth = 0; depth < 8 && current; depth += 1) {
      const id = current.getAttribute?.("data-job-id") || current.getAttribute?.("data-occludable-job-id") || "";
      if (linkedin && /^\d{5,}$/.test(id)) return `https://www.linkedin.com/jobs/view/${id}/`;
      if (jobright && /^[a-f0-9]{12,}$/i.test(id)) return `https://jobright.ai/jobs/info/${id}`;
      const link = current.matches?.("a[href]") ? current : current.querySelector?.("a[href]");
      const href = link ? absolute(link.getAttribute("href") || "") : "";
      if (linkedin && href) {
        const match = href.match(/\/jobs\/view\/(?:.*-)?(\d{6,})/);
        let queryId = "";
        try {
          queryId = new URL(href).searchParams.get("currentJobId") || "";
        } catch {
          queryId = "";
        }
        const found = match?.[1] || (/^\d{5,}$/.test(queryId) ? queryId : "");
        if (found) return `https://www.linkedin.com/jobs/view/${found}/`;
      }
      if (jobright && href) {
        const match = href.match(/\/jobs\/info\/([a-f0-9]{12,})/i);
        if (match) return `https://jobright.ai/jobs/info/${match[1]}`;
      }
      current = current.parentElement;
    }
    return "";
  };

  if (!platformUrl) {
    const selectors = [
      "[aria-selected='true']",
      "[aria-current='page']",
      "[aria-current='true']",
      ".jobs-search-results-list__list-item--active",
      ".jobs-search-results__list-item--active",
      ".job-card-list--active",
      "[class*='job-card'][class*='active']",
      "[class*='job-card'][class*='selected']",
    ];
    for (const selector of selectors) {
      const found = jobFromNode(document.querySelector(selector));
      if (found) {
        platformUrl = found;
        break;
      }
    }
  }

  const jobId = platformUrl.match(/\/jobs\/info\/([a-f0-9]{12,})/i)?.[1]
    || platformUrl.match(/\/jobs\/view\/(\d{5,})/i)?.[1]
    || "";

  const employerFromHref = (href) => {
    let destination;
    try {
      destination = new URL(href, location.href);
    } catch {
      return "";
    }
    const keys = ["url", "externalUrl", "postApplyUrl", "applyUrl", "redirect", "redirectUrl", "destination"];
    for (const key of keys) {
      const value = destination.searchParams.get(key) || "";
      if (!/^https?:\/\//i.test(value)) continue;
      try {
        const embedded = new URL(value);
        const host = embedded.hostname.replace(/^www\./, "").toLowerCase();
        if (host === "linkedin.com" || host.endsWith(".linkedin.com")) continue;
        if (!embedded.pathname || embedded.pathname === "/") continue;
        embedded.hash = "";
        return embedded.toString();
      } catch {
        continue;
      }
    }
    const host = destination.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "linkedin.com" || host.endsWith(".linkedin.com") || host === "jobright.ai" || host.endsWith(".jobright.ai")) {
      return "";
    }
    if (!destination.pathname || destination.pathname === "/") return "";
    destination.hash = "";
    return destination.toString();
  };

  const linkedinApplyLink = () => {
    const detail = document.querySelector(
      ".jobs-search__job-details, .jobs-details__main-content, .scaffold-layout__detail, .jobs-details",
    );
    const controls = [...(detail || document).querySelectorAll("a[href], button, [role='link']")];
    for (const control of controls) {
      const label = `${control.getAttribute("aria-label") || ""} ${control.innerText || ""}`.replace(/\s+/g, " ").trim();
      if (!/^apply\b/i.test(label) || /easy apply/i.test(label)) continue;
      const candidates = [control.href || "", control.getAttribute("href") || "", control.closest("a[href]")?.href || ""];
      for (const name of control.getAttributeNames?.() || []) {
        candidates.push(control.getAttribute(name) || "");
      }
      for (const href of candidates) {
        const destination = href ? employerFromHref(href) : "";
        if (destination) return destination;
      }
    }
    const nodes = document.querySelectorAll("code, script");
    for (const node of nodes) {
      const text = node.textContent || "";
      const hasApplyField = text.includes("companyApplyUrl") || text.includes("externalApplyUrl") || text.includes("offsiteApply");
      if (text.length < 40 || !hasApplyField) continue;
      const pattern = /"(?:companyApplyUrl|externalApplyUrl|offsiteApplyUrl)"\s*:\s*"((?:\\.|[^"\\])+)"/g;
      let match;
      let nearest = "";
      let nearestDistance = 2500;
      while ((match = pattern.exec(text))) {
        const before = text.slice(Math.max(0, match.index - 2000), match.index);
        const after = text.slice(match.index, match.index + 800);
        const beforeAt = jobId ? before.lastIndexOf(jobId) : 0;
        const afterAt = jobId ? after.indexOf(jobId) : -1;
        if (jobId && beforeAt < 0 && afterAt < 0) continue;
        const distance = beforeAt >= 0 ? before.length - beforeAt : afterAt;
        if (distance > nearestDistance) continue;
        let value = match[1];
        try {
          value = JSON.parse(`"${match[1]}"`);
        } catch {
          value = value.replace(/\\\//g, "/").replace(/\\u0026/g, "&");
        }
        if (!/^https?:\/\//i.test(value) || /linkedin\.com/i.test(value)) continue;
        nearest = value;
        nearestDistance = distance;
      }
      if (nearest) return nearest;
    }
    return "";
  };

  const applicationFromAnchor = (anchor) => {
    const label = `${anchor.getAttribute("aria-label") || ""} ${anchor.innerText || anchor.textContent || ""}`.replace(/\s+/g, " ");
    let destination;
    try {
      destination = new URL(anchor.href, location.href);
    } catch {
      return null;
    }
    const postedFor = destination.searchParams.get("jr_id") || "";
    const labeled = /original job post/i.test(label);
    if (!labeled && !postedFor) return null;
    if (jobId && postedFor && postedFor !== jobId) return null;
    destination.hash = "";
    destination.searchParams.delete("jr_id");
    const postedHost = destination.hostname.replace(/^www\./, "").toLowerCase();
    if (!postedHost.includes(".")) return null;
    if (postedHost === "jobright.ai" || postedHost.endsWith(".jobright.ai")) return null;
    if (postedHost === "linkedin.com" || postedHost.endsWith(".linkedin.com")) return null;
    return { url: destination.toString(), labeled, matched: Boolean(jobId) && postedFor === jobId };
  };
  const applicationLinks = [...document.querySelectorAll("a[href]")].map(applicationFromAnchor).filter(Boolean);
  let originalJobPost =
    applicationLinks.find((link) => link.matched && link.labeled)?.url ||
    applicationLinks.find((link) => link.labeled)?.url ||
    applicationLinks.find((link) => link.matched)?.url ||
    "";
  if (!originalJobPost && linkedin) originalJobPost = linkedinApplyLink();

  const cleanLabel = (value) => {
    const text = (value || "").replace(/\s+/g, " ").trim();
    if (!text || text.length > 180 || /^\d{5,}$/.test(text) || /^https?:\/\//i.test(text)) return "";
    if (/^(jobs?|search|linkedin|jobright|apply|easy apply|save|promoted)$/i.test(text)) return "";
    return text;
  };
  const firstLine = (value) => cleanLabel((value || "").split(/[\n·|]/)[0]);
  const jsonNearJob = (key) => {
    if (!jobId) return "";
    const pattern = new RegExp(`"${key}"\\s*:\\s*"((?:\\\\.|[^"\\\\]){1,180})"`, "g");
    let nearest = "";
    let nearestDistance = 3000;
    for (const node of document.querySelectorAll("code, script")) {
      const text = node.textContent || "";
      if (!text.includes(jobId) || !text.includes(`"${key}"`)) continue;
      let match;
      while ((match = pattern.exec(text))) {
        const before = text.slice(Math.max(0, match.index - 1800), match.index);
        const at = before.lastIndexOf(jobId);
        if (at < 0) continue;
        const distance = before.length - at;
        if (distance > nearestDistance) continue;
        nearestDistance = distance;
        try {
          nearest = JSON.parse(`"${match[1]}"`);
        } catch {
          nearest = match[1].replace(/\\u0026/g, "&").replace(/\\\//g, "/");
        }
      }
    }
    return cleanLabel(nearest);
  };
  const linkedinFacts = () => {
    const detail = document.querySelector(
      ".jobs-search__job-details, .jobs-details__main-content, .scaffold-layout__detail, .jobs-details",
    );
    const companyName = (value) => {
      const text = firstLine(value);
      if (!text || /,/.test(text) || /\b(remote|hybrid|on-?site|united states|usa)\b/i.test(text)) return "";
      return text;
    };
    if (!detail) {
      const link = [...document.querySelectorAll("a[href*='/company/']")].find((anchor) => companyName(anchor.innerText));
      return { company: companyName(link?.innerText) || companyName(jsonNearJob("companyName")), role: jsonNearJob("title") };
    }
    const roleNode = detail.querySelector(
      ".job-details-jobs-unified-top-card__job-title, .jobs-unified-top-card__job-title, .job-details-jobs-unified-top-card__title",
    );
    const companyNode = detail.querySelector(
      ".job-details-jobs-unified-top-card__company-name, .jobs-unified-top-card__company-name",
    );
    let role = firstLine(roleNode?.innerText);
    let company = firstLine(companyNode?.innerText);
    if (!role) {
      const heading = firstLine(detail.querySelector("h1, h2")?.innerText);
      if (heading && !/job match|premium|about the job|people you can reach/i.test(heading)) role = heading;
    }
    if (!company) {
      const link = [...detail.querySelectorAll("a[href*='/company/']")].find((anchor) => firstLine(anchor.innerText));
      company = firstLine(link?.innerText);
    }
    company = companyName(company);
    if (!company) {
      const primary = detail.querySelector(
        ".job-details-jobs-unified-top-card__primary-description-container, .jobs-unified-top-card__primary-description, .job-details-jobs-unified-top-card__tertiary-description",
      );
      company = companyName(primary?.innerText);
    }
    return { company: company || companyName(jsonNearJob("companyName")), role: role || jsonNearJob("title") };
  };
  const facts = linkedin
    ? linkedinFacts()
    : { company: "", role: firstLine(document.querySelector("h1")?.innerText) };

  return { url: platformUrl, originalJobPost, company: facts.company, role: facts.role };
}

function tabPlatform(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    if (host === "linkedin.com" || host.endsWith(".linkedin.com")) return "linkedin";
    if (host === "jobright.ai" || host.endsWith(".jobright.ai")) return "jobright";
  } catch {
    return "";
  }
  return "";
}

function signedInJob(url) {
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return Promise.resolve(null);
  }
  if (!host.endsWith("linkedin.com") && !host.endsWith("jobright.ai")) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 12000);
    try {
      chrome.runtime.sendMessage({ type: "signed-in-job", url }, (job) => {
        clearTimeout(timer);
        const payload = job?.payload;
        if (
          chrome.runtime.lastError ||
          (job?.source !== "linkedin" && job?.source !== "jobright") ||
          !payload ||
          typeof payload !== "object"
        ) {
          resolve(null);
          return;
        }
        resolve(job);
      });
    } catch {
      clearTimeout(timer);
      resolve(null);
    }
  });
}

async function selectedJobLink() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !tab.url || !tabPlatform(tab.url)) {
    return { platform: "", url: "", originalJobPost: "", company: "", role: "" };
  }
  try {
    const [injected] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: detectSelectedJob,
    });
    const found = injected?.result;
    const record = found && typeof found === "object" ? found : { url: "", originalJobPost: "", company: "", role: "" };
    return {
      platform: tabPlatform(tab.url),
      url: typeof record.url === "string" ? record.url : "",
      originalJobPost: typeof record.originalJobPost === "string" ? record.originalJobPost : "",
      company: typeof record.company === "string" ? record.company : "",
      role: typeof record.role === "string" ? record.role : "",
    };
  } catch {
    return { platform: tabPlatform(tab.url), url: "", originalJobPost: "", company: "", role: "" };
  }
}

loadSession().then(async (stored) => {
  session = stored;
  if (!session.token) {
    location.replace("login.html");
    return;
  }
  if (sessionRole(session.token) !== "JOB_GATHER") {
    location.replace("login.html");
    return;
  }
  await chrome.sidePanel.setOptions({ path: "check.html", enabled: true });
  const name = sessionName(session.token);
  avatar.textContent = initials(name);
  avatar.title = name;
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

noticeOk.addEventListener("click", hideNotice);
notice.addEventListener("click", (event) => {
  if (event.target === notice) hideNotice();
});

checkForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  showError("");
  hideNotice();
  show(sheetNote, false);
  show(sheetErrorRow, false);
  savedJobId = "";
  checkButton.disabled = true;
  checkButton.textContent = "Checking…";
  addButton.disabled = true;
  try {
    const selected = await selectedJobLink();
    if (selected.platform) {
      if (!selected.url) {
        showError("Select a job on this page, then check again.");
        addButton.disabled = !result;
        return;
      }
      jobLink.value = selected.url;
    }
    const url = jobLink.value.trim();
    if (!url) {
      showError("Paste a job link, or open a selected job on Jobright or LinkedIn.");
      addButton.disabled = !result;
      return;
    }
    const sessionJob = await signedInJob(url);
    const data = await api(session, "/api/jobs/check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        url,
        originalJobPost: selected.platform ? selected.originalJobPost : "",
        company: selected.platform ? selected.company : "",
        role: selected.platform ? selected.role : "",
        sessionSource: sessionJob?.source || "",
        sessionPayload: sessionJob?.payload || null,
      }),
    });
    renderResult(data);
    if (data.bannedCompany && data.notice) showError(data.notice);
    else if (data.notice && !data.duplicate) showError(data.notice);
  } catch (error) {
    renderResult(null);
    showError(error instanceof Error ? error.message : "Could not check this job link.");
  } finally {
    checkButton.disabled = false;
    checkButton.textContent = "Check";
  }
});

addButton.addEventListener("click", async () => {
  if (!result) return;
  const missing = missingAddFields(result);
  if (missing.length > 0) {
    showNotice(jobAddBlockedMessage(missing));
    return;
  }
  showError("");
  hideNotice();
  addButton.disabled = true;
  addButton.textContent = "Adding…";
  try {
    const ban = await api(session, "/api/jobs/ban-check", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ company: result.company || "" }),
    });
    if (ban.bannedCompany) {
      addButton.disabled = false;
      addButton.textContent = "Add";
      showNotice(ban.notice || bannedCompanyMessage(result.company || ""));
      return;
    }
    const data = await api(session, "/api/jobs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(result),
    });
    savedJobId = data.jobUrl?.id || "";
    addButton.textContent = "Added";
    sheetNote.textContent = data.sheetNote || "";
    show(sheetNote, Boolean(data.sheetNote));
    sheetError.textContent = data.sheetError || "";
    show(sheetErrorRow, Boolean(data.sheetError));
    show(retryButton, Boolean(data.needsRetry && savedJobId));
  } catch (error) {
    addButton.disabled = false;
    addButton.textContent = "Add";
    const message = error instanceof Error ? error.message : "Could not add this job.";
    if (/not added|not obtained/i.test(message)) showNotice(message);
    else showError(message);
  }
});

openSheetButton.addEventListener("click", async () => {
  show(openSheetError, false);
  openSheetButton.disabled = true;
  openSheetButton.textContent = "Opening…";
  const popup = window.open("about:blank", "_blank");
  try {
    const techSkillId = result?.techSkillId?.trim() || "";
    const query = techSkillId ? `?techSkillId=${encodeURIComponent(techSkillId)}` : "";
    const data = await api(session, `/api/jobgather/sheets${query}`);
    const urls = (data.sheets || []).map((sheet) => sheet.url).filter(Boolean);
    if (urls.length === 0) {
      popup?.close();
      openSheetError.textContent = "No profile has a URL sheet yet.";
      show(openSheetError, true);
      return;
    }
    if (popup) popup.location.href = urls[0];
    else window.open(urls[0], "_blank", "noopener,noreferrer");
    for (const url of urls.slice(1)) window.open(url, "_blank", "noopener,noreferrer");
  } catch (error) {
    popup?.close();
    openSheetError.textContent = error instanceof Error ? error.message : "Could not open this Google Sheet.";
    show(openSheetError, true);
  } finally {
    openSheetButton.disabled = false;
    openSheetButton.textContent = "Google sheet";
  }
});

retryButton.addEventListener("click", async () => {
  if (!savedJobId) return;
  retryButton.disabled = true;
  retryButton.textContent = "Retrying…";
  try {
    const data = await api(session, `/api/jobs/${savedJobId}/sheets`, { method: "POST" });
    sheetNote.textContent = data.sheetNote || "";
    show(sheetNote, Boolean(data.sheetNote));
    sheetError.textContent = data.sheetError || "";
    show(sheetErrorRow, Boolean(data.sheetError));
    show(retryButton, Boolean(data.needsRetry));
  } catch (error) {
    sheetError.textContent = error instanceof Error ? error.message : "Could not retry the Google Sheet.";
    show(sheetErrorRow, true);
    show(retryButton, true);
  } finally {
    retryButton.disabled = false;
    retryButton.textContent = "Retry";
  }
});
