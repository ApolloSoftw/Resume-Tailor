export type WorkHistoryItem = {
  role: string;
  company: string;
  location: string;
  startDate: string;
  endDate: string;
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

const WORK_KEYS = ["role", "company", "location", "startDate", "endDate"] as const;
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
  return { role: "", company: "", location: "", startDate: "", endDate: "" };
}

export function emptyEducation(): EducationItem {
  return { university: "", degree: "", major: "", startDate: "", endDate: "" };
}
