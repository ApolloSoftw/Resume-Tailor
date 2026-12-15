import { safeFetch } from "@/lib/employer/network";

function acceptCompany(value: string) {
  const text = value
    .replace(/\\u0026/g, "&")
    .replace(/\\"/g, '"')
    .replace(/&amp;/gi, "&")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+\|\s+LinkedIn$/i, "");
  if (!text || text.length > 80) return "";
  if (/^\d{5,}$/.test(text) || /^https?:\/\//i.test(text)) return "";
  if (/^(untitled job|linkedin|jobright|indeed|jobs?|search|apply|easy apply|save|promoted|careers?|united states|usa)$/i.test(text)) {
    return "";
  }
  if (/^careers\b/i.test(text)) return "";
  return text;
}

function nameFromOrganization(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return "";
  const record = value as Record<string, unknown>;
  return typeof record.name === "string" ? acceptCompany(record.name) : "";
}

function companyFromJson(value: unknown, depth = 0): string {
  if (depth > 12 || value == null) return "";
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return "";
    try {
      return companyFromJson(JSON.parse(trimmed), depth + 1);
    } catch {
      return "";
    }
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = companyFromJson(item, depth + 1);
      if (found) return found;
    }
    return "";
  }
  if (typeof value !== "object") return "";
  const record = value as Record<string, unknown>;
  for (const key of ["company_name", "companyName", "organizationName", "organisationName"]) {
    if (typeof record[key] === "string") {
      const found = acceptCompany(record[key]);
      if (found) return found;
    }
  }
  for (const key of ["hiringOrganization", "hiring_organization", "sourceOrganization", "source_organization"]) {
    const found = nameFromOrganization(record[key]);
    if (found) return found;
  }
  if (record.company && typeof record.company === "object") {
    const found = nameFromOrganization(record.company);
    if (found) return found;
  }
  if (typeof record.company === "string") {
    const found = acceptCompany(record.company);
    if (found) return found;
  }
  for (const child of Object.values(record)) {
    const found = companyFromJson(child, depth + 1);
    if (found) return found;
  }
  return "";
}

function firstStructuredName(html: string) {
  const patterns = [
    /sourceOrganization\s*:\s*\{[\s\S]{0,500}?name\s*:\s*"([^"\\]+)"/i,
    /"sourceOrganization"\s*:\s*\{[\s\S]{0,500}?"name"\s*:\s*"([^"\\]+)"/i,
    /hiringOrganization\s*:\s*\{[\s\S]{0,500}?name\s*:\s*"([^"\\]+)"/i,
    /"hiringOrganization"\s*:\s*\{[\s\S]{0,500}?"name"\s*:\s*"([^"\\]+)"/i,
    /"(?:company_name|companyName|organizationName)"\s*:\s*"([^"\\]+)"/i,
    /(?:company_name|companyName|organizationName)\s*:\s*"([^"\\]+)"/i,
  ];
  for (const pattern of patterns) {
    const found = acceptCompany(html.match(pattern)?.[1] ?? "");
    if (found) return found;
  }
  return "";
}

function companyFromHtml(html: string) {
  const scripts = html.matchAll(/<script[^>]*type=["']application\/(?:ld\+)?json["'][^>]*>([\s\S]*?)<\/script>/gi);
  for (const script of scripts) {
    try {
      const found = companyFromJson(JSON.parse(script[1].trim()));
      if (found) return found;
    } catch {
      continue;
    }
  }
  const structured = firstStructuredName(html);
  if (structured) return structured;
  const title = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]?.replace(/\s+/g, " ").trim() ?? "";
  const prefixed = title.match(/^(.{2,60}?)\s+[-|–—]\s+Careers\b/i);
  return prefixed ? acceptCompany(prefixed[1]) : "";
}

export function companyFromDocument(body: string, contentType = "") {
  const trimmed = body.trim();
  if (!trimmed) return "";
  const asJson = /json/i.test(contentType) || trimmed.startsWith("{") || trimmed.startsWith("[");
  if (asJson) {
    try {
      const found = companyFromJson(JSON.parse(trimmed));
      if (found) return found;
    } catch {
      return companyFromHtml(body);
    }
  }
  return companyFromHtml(body);
}

export async function companyNameFromUrl(url: string) {
  const page = await safeFetch(url, {
    accept: "text/html,application/xhtml+xml,application/json",
    timeoutMs: 8000,
  });
  if (!page?.ok || page.blocked || !page.body) return "";
  return companyFromDocument(page.body, page.contentType);
}
