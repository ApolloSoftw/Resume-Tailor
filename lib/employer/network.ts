import { lookup } from "node:dns/promises";

export type SafeResponse = {
  ok: boolean;
  status: number;
  finalUrl: string;
  body: string;
  contentType: string;
  blocked: boolean;
};

const MAX_BYTES = 1_500_000;
const MAX_REDIRECTS = 5;
const CACHE_LIMIT = 30;
const BLOCKED_NAMES = new Set([
  "localhost",
  "metadata.google.internal",
  "metadata.aws.internal",
  "instance-data",
]);

type CacheEntry = { expires: number; value: SafeResponse };
const responseCache = new Map<string, CacheEntry>();
const dnsCache = new Map<string, { expires: number; blocked: boolean }>();
const hostQueues = new Map<string, Promise<void>>();
let activeFetches = 0;
const fetchWaiters: Array<() => void> = [];

function delay(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function hostIsBlocked(hostname: string) {
  const host = hostname.replace(/^\[|\]$/g, "").toLowerCase().replace(/\.$/, "");
  if (!host || BLOCKED_NAMES.has(host)) return true;
  if (host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localdomain")) {
    return true;
  }
  if (/^\d+$/.test(host)) return true;
  const mapped = host.startsWith("::ffff:") ? host.slice(7) : host;
  if (mapped === "::1" || mapped === "0.0.0.0" || mapped === "::") return true;
  const parts = mapped.split(".").map((part) => Number(part));
  if (parts.length === 4 && parts.every((part) => Number.isInteger(part) && part >= 0 && part <= 255)) {
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (mapped.includes(":")) {
    if (mapped.startsWith("fe80:") || mapped.startsWith("fc") || mapped.startsWith("fd")) return true;
  }
  return false;
}

async function dnsBlocked(hostname: string) {
  const host = hostname.toLowerCase();
  const cached = dnsCache.get(host);
  if (cached && cached.expires > Date.now()) return cached.blocked;
  if (hostIsBlocked(host)) return true;
  try {
    const records = await lookup(host, { all: true, verbatim: true });
    const blocked = records.length === 0 || records.some((record) => hostIsBlocked(record.address));
    dnsCache.set(host, { expires: Date.now() + 5 * 60 * 1000, blocked });
    return blocked;
  } catch {
    return true;
  }
}

export async function isPublicHttpUrl(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "80" && url.port !== "443") return false;
  return !(await dnsBlocked(url.hostname));
}

async function acquireFetch() {
  if (activeFetches < 4) {
    activeFetches += 1;
    return;
  }
  await new Promise<void>((resolve) => fetchWaiters.push(resolve));
  activeFetches += 1;
}

function releaseFetch() {
  activeFetches -= 1;
  fetchWaiters.shift()?.();
}

function enqueueHost<T>(host: string, task: () => Promise<T>) {
  const previous = hostQueues.get(host) ?? Promise.resolve();
  const run = previous
    .catch(() => undefined)
    .then(async () => {
      await delay(350);
      return task();
    });
  hostQueues.set(
    host,
    run.then(
      () => undefined,
      () => undefined,
    ),
  );
  return run;
}

function remember(key: string, value: SafeResponse, ttlMs: number) {
  responseCache.set(key, { expires: Date.now() + ttlMs, value });
  while (responseCache.size > CACHE_LIMIT) {
    const oldest = responseCache.keys().next().value;
    if (!oldest) break;
    responseCache.delete(oldest);
  }
}

async function readBody(response: Response) {
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_BYTES) return "";
  const reader = response.body?.getReader();
  if (!reader) return "";
  const chunks: Uint8Array[] = [];
  let received = 0;
  while (received < MAX_BYTES) {
    const step = await reader.read();
    if (step.done) break;
    received += step.value.byteLength;
    if (received > MAX_BYTES) {
      await reader.cancel();
      return "";
    }
    chunks.push(step.value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export async function safeFetch(
  rawUrl: string,
  init?: {
    method?: "GET" | "POST";
    headers?: Record<string, string>;
    body?: string;
    timeoutMs?: number;
    accept?: string;
  },
): Promise<SafeResponse | null> {
  const method = init?.method ?? "GET";
  const cacheKey = `${method} ${rawUrl} ${init?.body ?? ""}`;
  const cached = responseCache.get(cacheKey);
  if (cached && cached.expires > Date.now()) return cached.value;

  let current = rawUrl;
  if (!(await isPublicHttpUrl(current))) return null;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const url = new URL(current);
    const timeoutMs = init?.timeoutMs ?? 8000;
    const response = await enqueueHost(url.hostname, async () => {
      await acquireFetch();
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        return await fetch(current, {
          method: hop === 0 ? method : "GET",
          body: hop === 0 && method === "POST" ? init?.body : undefined,
          redirect: "manual",
          cache: "no-store",
          signal: controller.signal,
          headers: {
            Accept: init?.accept ?? "text/html,application/xhtml+xml,application/json",
            "User-Agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36",
            ...init?.headers,
          },
        });
      } finally {
        clearTimeout(timer);
        releaseFetch();
      }
    });

    const location = response.headers.get("location");
    if (response.status >= 300 && response.status < 400 && location && method !== "POST") {
      const next = new URL(location, current).toString();
      if (!(await isPublicHttpUrl(next))) {
        const blocked = { ok: false, status: response.status, finalUrl: current, body: "", contentType: "", blocked: true };
        remember(cacheKey, blocked, 60_000);
        return blocked;
      }
      current = next;
      continue;
    }

    const body = await readBody(response);
    const result: SafeResponse = {
      ok: response.status >= 200 && response.status < 300 && body.length > 0,
      status: response.status,
      finalUrl: current,
      body,
      contentType: response.headers.get("content-type") ?? "",
      blocked: response.status === 401 || response.status === 403 || response.status === 429,
    };
    remember(cacheKey, result, result.ok ? 10 * 60 * 1000 : 60_000);
    return result;
  }

  const tooMany = { ok: false, status: 0, finalUrl: current, body: "", contentType: "", blocked: true };
  remember(cacheKey, tooMany, 60_000);
  return tooMany;
}
