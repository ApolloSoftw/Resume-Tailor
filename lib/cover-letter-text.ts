import { profilePlace } from "@/lib/profile-fields";
import { parseCoverLetterJson } from "@/lib/resume-pdf";

function plain(value: string) {
  return value.replace(/\*\*/g, "").trim();
}

function letterDate(value: Date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York",
    month: "long",
    day: "numeric",
    year: "numeric",
  }).format(value);
}

function closingLines(closing: string, name: string) {
  const signature = name.trim();
  const escaped = signature.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return closing
    .split(/\n+/)
    .map((line) => plain(line))
    .filter(Boolean)
    .map((line) => (signature ? line.replace(new RegExp(`(?:[,\\s]+)?${escaped}\\s*$`, "i"), "").trim() : line))
    .filter(Boolean);
}

export function coverLetterPlainText(
  raw: string,
  profile: {
    name: string;
    email: string;
    phone: string;
    city: string;
    state: string;
    linkedinUrl: string;
  },
  bidDate: Date,
) {
  const letter = parseCoverLetterJson(raw);
  if (!letter) return plain(raw);

  const lines: string[] = [];
  if (profile.name.trim()) lines.push(plain(profile.name));
  const contact = [profilePlace(profile.city, profile.state, ""), profile.email, profile.phone, profile.linkedinUrl]
    .map(plain)
    .filter(Boolean);
  if (contact.length) lines.push(contact.join(" | "));
  lines.push("", letterDate(bidDate));
  if (letter.company) lines.push(plain(letter.company));
  if (letter.role) lines.push(plain(letter.role));
  lines.push("", plain(letter.greeting));
  for (const paragraph of letter.paragraphs) {
    const text = plain(paragraph);
    if (text) lines.push("", text);
  }
  const closing = closingLines(letter.closing, profile.name);
  if (closing.length) lines.push("", ...closing);
  if (profile.name.trim()) lines.push(plain(profile.name));
  return lines.join("\n").trim();
}
