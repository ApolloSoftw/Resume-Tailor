export const PROMPT_LIMIT = 8000;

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
  if (prompt.length > PROMPT_LIMIT) return { prompt, error: "That prompt is too long." };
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
