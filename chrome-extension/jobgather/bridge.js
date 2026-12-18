const origins = new Set([
  "https://resume.apollosoftw.com",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
]);

window.addEventListener("message", (event) => {
  if (event.source !== window || !origins.has(event.origin)) return;
  const data = event.data;
  if (!data || data.type !== "apollo-signed-in-job-request") return;
  if (typeof data.requestId !== "string" || typeof data.url !== "string" || data.url.length > 2000) return;
  window.postMessage({ type: "apollo-signed-in-job-ack", requestId: data.requestId }, event.origin);
  chrome.runtime.sendMessage({ type: "signed-in-job", url: data.url }, (job) => {
    const failed = Boolean(chrome.runtime.lastError);
    const session =
      !failed && job && (job.source === "linkedin" || job.source === "jobright") && job.payload && typeof job.payload === "object"
        ? { source: job.source, payload: job.payload }
        : null;
    window.postMessage({ type: "apollo-signed-in-job", requestId: data.requestId, job: session }, event.origin);
  });
});
