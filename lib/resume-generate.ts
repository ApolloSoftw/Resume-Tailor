import { loadPlatformJob } from "@/lib/job-platform";
import { safeFetch } from "@/lib/employer/network";
import type { EducationItem, WorkHistoryItem } from "@/lib/profile-fields";
import { prisma } from "@/lib/prisma";

export type ResumeCandidate = {
  name: string;
  email: string;
  phone: string;
  location: string;
  linkedinUrl: string;
  basicPrompt: string;
  summaryPrompt: string;
  includeSummary: boolean;
  techSkillPrompt: string;
  includeTechSkills: boolean;
  jobs: WorkHistoryItem[];
  education: EducationItem[];
};

type Usage = {
  prompt_tokens?: number;
  completion_tokens?: number;
  input_tokens?: number;
  output_tokens?: number;
  cost?: number;
  total_cost?: number;
  prompt_tokens_details?: {
    cached_tokens?: number;
    cache_write_tokens?: number;
    cache_write_tokens_details?: { ttl_30m_tokens?: number; ttl_12h_tokens?: number };
  };
};

const MODEL_PRICES: Array<{
  match: RegExp;
  input: number;
  output: number;
  cached?: number;
  longAfter?: number;
}> = [
  { match: /gpt-6\.2-sol/i, input: 2, output: 10, cached: 0.1, longAfter: 272_000 },
  { match: /gpt-6-luna/i, input: 0.1, output: 0.5, cached: 0.01, longAfter: 272_000 },
  { match: /gpt-4o-mini/i, input: 0.15, output: 0.6, cached: 0.075 },
  { match: /gpt-4o/i, input: 2.5, output: 10, cached: 1.25 },
  { match: /gpt-4\.1-nano/i, input: 0.1, output: 0.4, cached: 0.025 },
  { match: /gpt-4\.1-mini/i, input: 0.4, output: 1.6, cached: 0.1 },
  { match: /gpt-4\.1/i, input: 2, output: 8, cached: 0.5 },
  { match: /o4-mini/i, input: 1.1, output: 4.4, cached: 0.275 },
  { match: /o3-mini/i, input: 1.1, output: 4.4, cached: 0.55 },
  { match: /o3/i, input: 2, output: 8, cached: 0.5 },
];

function modelCandidates(model: string) {
  const trimmed = model.trim();
  const slug = trimmed.toLowerCase().replace(/[\s_]+/g, "-");
  return [...new Set([slug, trimmed])];
}

function tierMultiplier(serviceTier: string | undefined) {
  const tier = (serviceTier || "default").toLowerCase();
  if (tier === "fast" || tier === "priority") return 2;
  if (tier === "ultrafast") return 3;
  return 1;
}

function stripHtml(html: string) {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&quot;/gi, '"')
    .replace(/\s+/g, " ")
    .trim();
}

export async function jobPostingText(url: string) {
  if (!url) return "";
  try {
    const platform = await loadPlatformJob(url);
    if (platform?.text) return platform.text.slice(0, 12000);
  } catch {
    // The page fetch below still gives the model something to tailor from.
  }
  const page = await safeFetch(url, { accept: "text/html,application/xhtml+xml", timeoutMs: 12000 });
  if (!page?.ok || !page.body) return "";
  return stripHtml(page.body).slice(0, 12000);
}

function sectionNote(enabled: boolean, dedicated: string) {
  const lines = [enabled ? "This section is enabled and must appear in the resume." : "This section is disabled. Leave it empty."];
  if (dedicated.trim()) {
    lines.push("Dedicated prompt (follow this instead of the basic prompt for this section):");
    lines.push(dedicated.trim());
  } else if (enabled) {
    lines.push("No dedicated prompt. Follow the basic prompt and write this section in full. Do not leave it blank.");
  }
  return lines.join("\n");
}

export function resumePrompt(candidate: ResumeCandidate, job: { url: string; company: string; role: string; posting: string }) {
  const experience = candidate.jobs
    .map((item, index) =>
      [
        `Role ${index + 1}: ${item.role || "Role"} at ${item.company || "Company"}`,
        [item.startDate, item.endDate].filter(Boolean).join(" – "),
        item.location,
        sectionNote(true, item.prompt),
      ]
        .filter(Boolean)
        .join("\n"),
    )
    .join("\n\n");

  const education = candidate.education
    .map((item) =>
      [item.university, item.degree, item.major, [item.startDate, item.endDate].filter(Boolean).join(" – ")]
        .filter(Boolean)
        .join(", "),
    )
    .join("\n");

  return [
    "Write a tailored resume as JSON only.",
    "Keep the candidate's name, contact details, employer names, job titles, dates, locations, and education exactly as given.",
    "The basic prompt is the instruction for every section that has no dedicated prompt. Follow its structure, bullet counts, and tailoring rules, and write that content from the job posting.",
    "When a section has a dedicated prompt, follow that dedicated prompt for that section instead of the basic prompt.",
    "",
    "Return JSON with keys: name, headline, contact, summary, technicalSkills, experience, education.",
    "contact has email, phone, location, linkedin.",
    "technicalSkills is an array of keyword strings.",
    "experience is an array of {role, company, location, startDate, endDate, highlights}. highlights is an array of bullet strings, one bullet per string.",
    "A role with no dedicated prompt must still have the highlights the basic prompt requires. An empty highlights array is invalid for that role.",
    "education is an array of {university, degree, major, startDate, endDate}.",
    "When a section is disabled, summary must be an empty string or technicalSkills must be an empty array.",
    "",
    `Basic prompt:\n${candidate.basicPrompt.trim() || "None."}`,
    "",
    `Summary\n${sectionNote(candidate.includeSummary, candidate.summaryPrompt)}`,
    "",
    `Technical skills\n${sectionNote(candidate.includeTechSkills, candidate.techSkillPrompt)}`,
    "",
    `Candidate: ${candidate.name}`,
    `Email: ${candidate.email}`,
    `Phone: ${candidate.phone}`,
    `Location: ${candidate.location}`,
    `LinkedIn: ${candidate.linkedinUrl}`,
    "",
    "Professional experience:",
    experience || "None.",
    "",
    "Education:",
    education || "None.",
    "",
    `Job URL: ${job.url}`,
    `Company: ${job.company}`,
    `Role: ${job.role}`,
    "",
    "Job posting:",
    job.posting || "The posting text could not be loaded. Tailor from the company and role only.",
  ].join("\n");
}

function asObject(value: string) {
  const json = value.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
  const data = JSON.parse(json) as unknown;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  return data as Record<string, unknown>;
}

function applySectionFlags(resume: Record<string, unknown>, candidate: ResumeCandidate) {
  if (!candidate.includeSummary) resume.summary = "";
  if (!candidate.includeTechSkills) resume.technicalSkills = [];
  return resume;
}

function highlightsMissing(resume: Record<string, unknown>, candidate: ResumeCandidate) {
  if (!candidate.basicPrompt.trim()) return false;
  const experience = Array.isArray(resume.experience) ? resume.experience : [];
  return candidate.jobs.some((job, index) => {
    if (job.prompt.trim()) return false;
    const item = experience[index];
    if (!item || typeof item !== "object") return true;
    const highlights = (item as { highlights?: unknown }).highlights;
    if (!Array.isArray(highlights)) return true;
    return !highlights.some((entry) => typeof entry === "string" && entry.trim());
  });
}

function numberFrom(record: Record<string, unknown> | null, keys: string[]) {
  if (!record) return null;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return null;
}

export function resumeCost(
  model: string,
  usage: Usage | null,
  extra?: Record<string, unknown> | null,
  serviceTier?: string,
) {
  const direct = numberFrom(usage as Record<string, unknown> | null, ["cost", "total_cost"]) ?? numberFrom(extra ?? null, ["cost", "total_cost"]);
  if (direct !== null) return roundCost(direct);
  if (!usage) return 0;
  const name = model.toLowerCase().replace(/[\s_]+/g, "-");
  const prices = MODEL_PRICES.find((item) => item.match.test(name));
  if (!prices) return 0;
  const input = usage.prompt_tokens ?? usage.input_tokens ?? 0;
  const output = usage.completion_tokens ?? usage.output_tokens ?? 0;
  const cached = usage.prompt_tokens_details?.cached_tokens ?? 0;
  const written = usage.prompt_tokens_details?.cache_write_tokens ?? 0;
  const written12h = usage.prompt_tokens_details?.cache_write_tokens_details?.ttl_12h_tokens ?? 0;
  const written30m = Math.max(0, written - written12h);
  const ordinary = Math.max(0, input - cached - written);
  const long = prices.longAfter !== undefined && input > prices.longAfter;
  const inputRate = long ? prices.input * 2 : prices.input;
  const outputRate = long ? prices.output * 1.5 : prices.output;
  const cachedRate = long ? (prices.cached ?? prices.input) * 2 : (prices.cached ?? prices.input);
  const writeRate = inputRate * 1.25;
  const write12hRate = inputRate * 2.5;
  const tier = tierMultiplier(serviceTier);
  return roundCost(
    ((ordinary * inputRate +
      written30m * writeRate +
      written12h * write12hRate +
      cached * cachedRate +
      output * outputRate) /
      1_000_000) *
      tier,
  );
}

export function roundCost(value: number) {
  return Math.round(value * 1_000_000) / 1_000_000;
}

async function complete(model: string, apiKey: string, prompt: string) {
  const messages = [
    {
      role: "system",
      content:
        "You write tailored resumes. Return only a JSON object. A dedicated section prompt replaces the basic prompt for that section. When no dedicated prompt is given, follow the basic prompt and write the complete section, including experience bullets. Keep employers, titles, dates, and education exactly as given.",
    },
    { role: "user", content: prompt },
  ];
  const attempts: Record<string, unknown>[] = [
    { max_completion_tokens: 8000, response_format: { type: "json_object" } },
    { max_completion_tokens: 8000 },
  ];
  let lastError = "The resume model did not return a result.";
  let billed = 0;

  for (const modelId of modelCandidates(model)) {
    for (const extra of attempts) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ model: modelId, messages, ...extra }),
      });
      const payload = (await response.json()) as {
        error?: { message?: string };
        choices?: Array<{ message?: { content?: string } }>;
        usage?: Usage;
        service_tier?: string;
      };
      if (response.ok) {
        billed = roundCost(billed + resumeCost(modelId, payload.usage ?? null, null, payload.service_tier));
        const content = payload.choices?.[0]?.message?.content ?? "";
        if (content) return { content, cost: billed };
        lastError = "The resume model returned an empty response.";
        continue;
      }
      lastError = payload.error?.message || `Resume model request failed (${response.status}).`;
      if (/model/i.test(lastError) && /not found|does not exist|invalid/i.test(lastError)) break;
    }
  }
  return { error: lastError, cost: billed };
}

export async function generateTailoredResume(candidate: ResumeCandidate, job: { url: string; company: string; role: string; posting: string }) {
  const apiKey =
    (await prisma.apiKey.findFirst({ where: { purpose: "resume" } })) ??
    (await prisma.apiKey.findFirst({ where: { purpose: "Resume" } }));
  if (!apiKey?.value || !apiKey.model) {
    return { error: "No resume API key is configured." as const, cost: 0 };
  }

  let cost = 0;
  try {
    const prompt = resumePrompt(candidate, job);
    const drafts = [prompt, `${prompt}\n\nThe previous draft left experience highlights empty. Return the full JSON again and write every highlight the basic prompt requires for roles with no dedicated prompt.`];
    let resume: Record<string, unknown> | null = null;
    for (const draft of drafts) {
      const result = await complete(apiKey.model, apiKey.value, draft);
      cost = roundCost(cost + result.cost);
      if ("error" in result) return { error: result.error, cost };
      try {
        resume = asObject(result.content);
      } catch {
        resume = null;
      }
      if (!resume) return { error: "The resume model returned invalid JSON.", cost };
      if (!highlightsMissing(resume, candidate)) break;
      resume = null;
    }
    if (!resume) return { error: "The resume model left the experience bullets empty.", cost };
    return {
      json: JSON.stringify(applySectionFlags(resume, candidate), null, 2),
      cost,
    };
  } catch {
    return { error: "The resume model could not be reached.", cost };
  }
}
