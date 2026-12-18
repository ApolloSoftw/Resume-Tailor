export const PROMPT_LIMIT = 100000;

export type WorkHistoryItem = {
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
  prompt: string;
};

export type EducationItem = {
  university: string;
  degree: string;
  major: string;
  startDate: string;
  endDate: string;
};

export type ProfileDetails = {
  id: string;
  name: string;
  email: string;
  password: string;
  phone: string;
  age: number | null;
  address: string;
  city: string;
  state: string;
  zipcode: string;
  linkedinUrl: string;
  workHistory: WorkHistoryItem[];
  education: EducationItem[];
};

const WORK_KEYS = ["role", "company", "location", "startDate", "endDate", "prompt"] as const;
const EDUCATION_KEYS = ["university", "degree", "major", "startDate", "endDate"] as const;

function textRows<T extends Record<string, string>>(value: unknown, keys: readonly (keyof T)[]): T[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => {
    const record = item && typeof item === "object" ? (item as Record<string, unknown>) : {};
    const next = {} as T;
    for (const key of keys) {
      next[key] = String(record[key as string] ?? "") as T[keyof T];
    }
    return next;
  });
}

export function asWorkHistory(value: unknown) {
  return textRows<WorkHistoryItem>(value, WORK_KEYS);
}

export function asEducation(value: unknown) {
  return textRows<EducationItem>(value, EDUCATION_KEYS);
}

export function emptyJob(): WorkHistoryItem {
  return { role: "", company: "", location: "", startDate: "", endDate: "", prompt: "" };
}

export function cleanPrompt(value: unknown) {
  const prompt = typeof value === "string" ? value.trim() : "";
  if (prompt.length > PROMPT_LIMIT) {
    return { prompt, error: `That prompt is too long. Use ${PROMPT_LIMIT} characters or fewer.` };
  }
  return { prompt, error: null };
}

export function applyWorkPrompts(history: WorkHistoryItem[], prompts: unknown) {
  if (!Array.isArray(prompts) || prompts.length !== history.length) {
    return { history, error: "Save a dedicated prompt for each role." };
  }
  const next: WorkHistoryItem[] = [];
  for (let index = 0; index < history.length; index += 1) {
    const cleaned = cleanPrompt(prompts[index]);
    if (cleaned.error) return { history, error: cleaned.error };
    next.push({ ...history[index], prompt: cleaned.prompt });
  }
  return { history: next, error: null };
}

export function emptyEducation(): EducationItem {
  return { university: "", degree: "", major: "", startDate: "", endDate: "" };
}

export function profilePlace(city: string, state: string, zipcode: string) {
  const region = [state.trim(), zipcode.trim()].filter(Boolean).join(" ");
  return [city.trim(), region].filter(Boolean).join(", ");
}

export function profileAddressLine(address: string, city: string, state: string, zipcode: string) {
  return [address.trim(), profilePlace(city, state, zipcode)].filter(Boolean).join(", ");
}

export type ProfileWrite = {
  name: string;
  email: string;
  password: string;
  phone: string;
  age: number | null;
  address: string;
  city: string;
  state: string;
  zipcode: string;
  linkedinUrl: string;
  workHistory: WorkHistoryItem[];
  education: EducationItem[];
};

export function parseProfileWrite(body: {
  name?: string;
  email?: string;
  password?: string;
  phone?: string;
  age?: number | null;
  address?: string;
  city?: string;
  state?: string;
  zipcode?: string;
  linkedinUrl?: string;
  workHistory?: unknown;
  education?: unknown;
}): { profile: ProfileWrite } | { error: string } {
  const name = body.name?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  if (!name || !email) return { error: "Name and email are required." };
  const age = body.age === null || body.age === undefined || Number.isNaN(body.age) ? null : Math.trunc(body.age);
  const linkedinUrl = normalizeLinkedinUrl(body.linkedinUrl ?? "");
  if (linkedinUrl === null) return { error: "Enter a LinkedIn URL." };
  return {
    profile: {
      name,
      email,
      password: body.password ?? "",
      phone: body.phone?.trim() ?? "",
      age,
      address: body.address?.trim() ?? "",
      city: body.city?.trim() ?? "",
      state: body.state?.trim() ?? "",
      zipcode: body.zipcode?.trim() ?? "",
      linkedinUrl,
      workHistory: asWorkHistory(body.workHistory),
      education: asEducation(body.education),
    },
  };
}

function normalizeLinkedinUrl(value: string) {
  const trimmed = value.trim();
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return null;
    url.protocol = "https:";
    url.hash = "";
    return url.toString();
  } catch {
    return null;
  }
}
