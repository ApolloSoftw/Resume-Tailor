export const API_KEY_PURPOSES = ["jobgather", "resume", "QA"] as const;

export type ApiKeyPurpose = (typeof API_KEY_PURPOSES)[number];

export function canonicalApiKeyPurpose(value: string): ApiKeyPurpose | null {
  const trimmed = value.trim();
  const lower = trimmed.toLowerCase();
  if (lower === "jobgather" || lower === "job gather") return "jobgather";
  if (lower === "resume") return "resume";
  if (lower === "qa") return "QA";
  return null;
}
