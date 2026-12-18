export function resumeJobLink(input: {
  platform: string;
  jobPlatformLink: string;
  companyApplicationLink: string;
}) {
  const platform = input.platform.trim().toLowerCase();
  const stored = input.jobPlatformLink.trim();
  const companyLink = input.companyApplicationLink.trim();

  if (platform === "jobright" || platform.includes("jobright")) {
    return completePlatformLink(stored, (id) => `https://jobright.ai/jobs/info/${encodeURIComponent(id)}`) || companyLink;
  }
  if (platform === "linkedin" || platform.includes("linkedin")) {
    return completePlatformLink(stored, (id) => `https://www.linkedin.com/jobs/view/${encodeURIComponent(id)}`) || companyLink;
  }
  return companyLink;
}

function completePlatformLink(stored: string, build: (id: string) => string) {
  if (!stored) return "";
  if (/^https?:\/\//i.test(stored)) return stored;
  return build(stored);
}
