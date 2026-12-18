chrome.sidePanel
  .setPanelBehavior({ openPanelOnActionClick: true })
  .catch(() => undefined);

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => undefined);
});

function platformTarget(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    if (host === "linkedin.com" || host.endsWith(".linkedin.com")) {
      const current = parsed.searchParams.get("currentJobId");
      if (current && /^\d{5,}$/.test(current)) return { source: "linkedin", id: current };
      const parts = parsed.pathname.split("/").filter(Boolean);
      const view = parts.lastIndexOf("view");
      const slug = view >= 0 ? parts[view + 1] || "" : "";
      const match = slug.match(/(\d{5,})$/);
      if (match) return { source: "linkedin", id: match[1] };
    }
    if (host === "jobright.ai" || host.endsWith(".jobright.ai")) {
      const parts = parsed.pathname.split("/").filter(Boolean);
      const info = parts.lastIndexOf("info");
      const id = info >= 0 ? parts[info + 1] || "" : "";
      if (id) return { source: "jobright", id };
    }
  } catch {
    return null;
  }
  return null;
}

async function readJsonResponse(response) {
  const type = response.headers.get("content-type") || "";
  const text = await response.text();
  const trimmed = text.trim();
  if (!response.ok || /html/i.test(type) || trimmed.startsWith("<") || trimmed.length > 900000) return null;
  try {
    const payload = JSON.parse(trimmed);
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
    return payload;
  } catch {
    return null;
  }
}

async function linkedinCsrf() {
  if (!chrome.cookies?.get) return "";
  try {
    const cookie = await chrome.cookies.get({ url: "https://www.linkedin.com/", name: "JSESSIONID" });
    return (cookie?.value || "").replace(/^"|"$/g, "");
  } catch {
    return "";
  }
}

function jobrightHost(url) {
  try {
    const host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
    return host === "jobright.ai" || host.endsWith(".jobright.ai");
  } catch {
    return true;
  }
}

async function jobrightExternalLink(id) {
  const response = await fetch(
    `https://swan-api.jobright.ai/swan/share/job/link?jobId=${encodeURIComponent(id)}`,
    {
      credentials: "include",
      headers: {
        Accept: "application/json, text/plain, */*",
        "x-client-type": "web",
      },
    },
  );
  const payload = await readJsonResponse(response);
  let link = payload && typeof payload.result === "string" ? payload.result : "";
  for (let hop = 0; hop < 4 && link && jobrightHost(link); hop += 1) {
    const redirected = await fetch(link, { credentials: "include", redirect: "manual" });
    const location = redirected.headers.get("location");
    if (!location) return "";
    link = new URL(location, link).toString();
  }
  return link && !jobrightHost(link) ? link : "";
}

function putJobrightLink(payload, link) {
  if (!link || !payload || typeof payload !== "object") return payload;
  const result = payload.result && typeof payload.result === "object" ? payload.result : null;
  const detail = result && result.jobDetail && typeof result.jobDetail === "object" ? result.jobDetail : null;
  const job = detail && detail.jobResult && typeof detail.jobResult === "object" ? detail.jobResult : null;
  if (!job) return payload;
  if (typeof job.originalUrl !== "string" || jobrightHost(job.originalUrl)) job.originalUrl = link;
  if (typeof job.applyLink !== "string" || jobrightHost(job.applyLink)) job.applyLink = link;
  return payload;
}

async function directJob(target) {
  if (target.source === "jobright") {
    const response = await fetch(`https://swan-api.jobright.ai/swan/share/job/${encodeURIComponent(target.id)}`, {
      credentials: "include",
      headers: {
        Accept: "application/json, text/plain, */*",
        "x-client-type": "web",
      },
    });
    const payload = await readJsonResponse(response);
    if (!payload) return null;
    try {
      const link = await jobrightExternalLink(target.id);
      putJobrightLink(payload, link);
    } catch {
      // The page's Original Job Post link is still sent with the check.
    }
    return { source: "jobright", payload };
  }
  const csrf = await linkedinCsrf();
  if (!csrf) return null;
  const endpoints = [
    `https://www.linkedin.com/voyager/api/jobs/jobPostings/${encodeURIComponent(target.id)}`,
    `https://www.linkedin.com/voyager/api/jobs/jobPostings/${encodeURIComponent(target.id)}?decorationId=com.linkedin.voyager.deco.jobs.web.shared.WebFullJobPosting-65`,
  ];
  for (const endpoint of endpoints) {
    const response = await fetch(endpoint, {
      credentials: "include",
      headers: {
        accept: "application/vnd.linkedin.normalized+json+2.1",
        "csrf-token": csrf,
        "x-restli-protocol-version": "2.0.0",
        "x-li-lang": "en_US",
      },
    });
    const payload = await readJsonResponse(response);
    if (payload) return { source: "linkedin", payload };
  }
  return null;
}

async function fetchSignedInInPage(source, id, csrf) {
  try {
    const read = async (response) => {
      const type = response.headers.get("content-type") || "";
      const text = await response.text();
      const trimmed = text.trim();
      if (!response.ok || /html/i.test(type) || trimmed.startsWith("<") || trimmed.length > 900000) return null;
      const payload = JSON.parse(trimmed);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
      return { source, payload };
    };
    if (source === "jobright") {
      const response = await fetch(`https://swan-api.jobright.ai/swan/share/job/${encodeURIComponent(id)}`, {
        credentials: "include",
        headers: { Accept: "application/json, text/plain, */*", "x-client-type": "web" },
      });
      return await read(response);
    }
    const token = (csrf || (document.cookie.match(/(?:^|;\s*)JSESSIONID="?([^";]+)/) || [])[1] || "").replace(/^"|"$/g, "");
    if (!token) return null;
    const endpoints = [
      `https://www.linkedin.com/voyager/api/jobs/jobPostings/${encodeURIComponent(id)}`,
      `https://www.linkedin.com/voyager/api/jobs/jobPostings/${encodeURIComponent(id)}?decorationId=com.linkedin.voyager.deco.jobs.web.shared.WebFullJobPosting-65`,
    ];
    for (const endpoint of endpoints) {
      const response = await fetch(endpoint, {
        credentials: "include",
        headers: {
          accept: "application/vnd.linkedin.normalized+json+2.1",
          "csrf-token": token,
          "x-restli-protocol-version": "2.0.0",
          "x-li-lang": "en_US",
        },
      });
      const job = await read(response);
      if (job) return job;
    }
    return null;
  } catch {
    return null;
  }
}

async function tabJob(target) {
  const patterns =
    target.source === "linkedin"
      ? ["https://www.linkedin.com/*", "https://linkedin.com/*"]
      : ["https://jobright.ai/*", "https://*.jobright.ai/*"];
  const tabs = await chrome.tabs.query({ url: patterns });
  const tab = tabs.find((item) => item.id);
  if (!tab?.id) return null;
  const csrf = target.source === "linkedin" ? await linkedinCsrf() : "";
  try {
    const [injected] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: fetchSignedInInPage,
      args: [target.source, target.id, csrf],
    });
    const found = injected?.result;
    if (!found || found.source !== target.source || !found.payload || typeof found.payload !== "object") return null;
    return { source: target.source, payload: found.payload };
  } catch {
    return null;
  }
}

async function signedInJob(url) {
  const target = platformTarget(typeof url === "string" ? url : "");
  if (!target) return null;
  try {
    const direct = await directJob(target);
    if (direct) return direct;
  } catch {
    // An open job-site tab can still use the signed-in session.
  }
  try {
    return await tabJob(target);
  } catch {
    return null;
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== "signed-in-job") return;
  signedInJob(message.url).then(sendResponse).catch(() => sendResponse(null));
  return true;
});
