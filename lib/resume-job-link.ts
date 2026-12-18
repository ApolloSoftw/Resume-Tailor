export function platformJobLink(input: { platform: string; jobPlatformLink: string }) {
  const platform = input.platform.trim().toLowerCase();
  const stored = input.jobPlatformLink.trim();
  if (platform.includes("jobright")) {
    return completePlatformLink(stored, (id) => `https://jobright.ai/jobs/info/${encodeURIComponent(id)}`);
  }
  if (platform.includes("linkedin")) {
    return completePlatformLink(stored, (id) => `https://www.linkedin.com/jobs/view/${encodeURIComponent(id)}`);
  }
  return /^https?:\/\//i.test(stored) ? stored : "";
}

export function resumeJobLink(input: {
  platform: string;
  jobPlatformLink: string;
  companyApplicationLink: string;
}) {
  return platformJobLink(input) || input.companyApplicationLink.trim();
}

function completePlatformLink(stored: string, build: (id: string) => string) {
  if (!stored) return "";
  if (/^https?:\/\//i.test(stored)) return stored;
  return build(stored);
}
