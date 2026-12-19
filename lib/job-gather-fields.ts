const PLATFORM_HOSTS = [
  "linkedin.com",
  "jobright.ai",
  "indeed.com",
  "glassdoor.com",
  "ziprecruiter.com",
  "dice.com",
  "monster.com",
  "simplyhired.com",
  "wellfound.com",
  "angel.co",
  "builtin.com",
  "remoteok.com",
  "weworkremotely.com",
];

export function missingJobField(value: string | undefined) {
  const text = value?.trim() ?? "";
  return !text || text === "—" || text.toLowerCase() === "untitled job";
}

export function employerApplicationLink(raw: string | undefined) {
  const trimmed = raw?.trim() ?? "";
  if (!trimmed) return "";
  try {
    const url = new URL(trimmed.includes("://") ? trimmed : `https://${trimmed}`);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    const host = url.hostname.replace(/^www\./, "").toLowerCase();
    if (PLATFORM_HOSTS.some((suffix) => host === suffix || host.endsWith(`.${suffix}`))) return "";
    return url.toString();
  } catch {
    return "";
  }
}

export function missingJobAddFields(input: {
  company?: string;
  role?: string;
  title?: string;
  applicationLink?: string;
}) {
  const missing: string[] = [];
  if (missingJobField(input.company)) missing.push("company name");
  if (missingJobField(input.role || input.title)) missing.push("role");
  if (!employerApplicationLink(input.applicationLink)) missing.push("company application link");
  return missing;
}

export function jobAddBlockedMessage(missing: string[]) {
  if (missing.length === 0) return "";
  const list =
    missing.length === 1
      ? missing[0]
      : `${missing.slice(0, -1).join(", ")} and ${missing[missing.length - 1]}`;
  const verb = missing.length === 1 ? "was" : "were";
  return `This job was not added because the ${list} ${verb} not obtained correctly.`;
}
