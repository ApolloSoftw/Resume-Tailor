import { parseResumeJson } from "@/lib/resume-pdf";

function plain(value: string) {
  return value.replace(/\*\*/g, "").trim();
}

export function resumePlainText(raw: string) {
  const resume = parseResumeJson(raw);
  if (!resume) return plain(raw);
  const lines: string[] = [];
  if (resume.name) lines.push(plain(resume.name));
  if (resume.headline) lines.push(plain(resume.headline));
  const contact = [resume.contact.email, resume.contact.phone, resume.contact.location, resume.contact.linkedin]
    .map(plain)
    .filter(Boolean);
  if (contact.length) lines.push(contact.join(" | "));
  if (resume.summary) {
    lines.push("", "Summary", plain(resume.summary));
  }
  if (resume.technicalSkills.length) {
    lines.push("", "Technical skills");
    for (const skill of resume.technicalSkills) {
      const text = plain(skill);
      if (text) lines.push(text);
    }
  }
  if (resume.experience.length) {
    lines.push("", "Experience");
    for (const job of resume.experience) {
      const title = [job.role, job.company].map(plain).filter(Boolean).join(", ");
      const meta = [[job.startDate, job.endDate].map(plain).filter(Boolean).join(" – "), plain(job.location)]
        .filter(Boolean)
        .join(" · ");
      if (title) lines.push(title);
      if (meta) lines.push(meta);
      for (const highlight of job.highlights) {
        const text = plain(highlight);
        if (text) lines.push(`- ${text}`);
      }
      lines.push("");
    }
  }
  if (resume.education.length) {
    lines.push("Education");
    for (const school of resume.education) {
      const title = [school.degree, school.major, school.university].map(plain).filter(Boolean).join(", ");
      const dates = [school.startDate, school.endDate].map(plain).filter(Boolean).join(" – ");
      if (title) lines.push(title);
      if (dates) lines.push(dates);
    }
  }
  return lines.join("\n").trim();
}
