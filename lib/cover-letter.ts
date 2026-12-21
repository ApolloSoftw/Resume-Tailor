import { prisma } from "@/lib/prisma";
import { resumeCost, roundCost } from "@/lib/resume-generate";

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

function modelCandidates(model: string) {
  const trimmed = model.trim();
  const slug = trimmed.toLowerCase().replace(/[\s_]+/g, "-");
  return [...new Set([slug, trimmed])];
}

function asLetter(content: string) {
  const json = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
  const data = JSON.parse(json) as unknown;
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  const record = data as Record<string, unknown>;
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  const paragraphs = Array.isArray(record.paragraphs)
    ? record.paragraphs.map((item) => text(item)).filter(Boolean).slice(0, 6)
    : [];
  if (paragraphs.length === 0) return null;
  return {
    company: text(record.company),
    role: text(record.role),
    greeting: text(record.greeting) || "Dear Hiring Manager,",
    paragraphs,
    closing: text(record.closing) || "Sincerely,",
  };
}

async function complete(model: string, apiKey: string, prompt: string) {
  const messages = [
    {
      role: "system",
      content:
        "You write a job application cover letter from the supplied resume. Return only JSON. Do not invent employers, titles, dates, or tools that are not in the resume.",
    },
    { role: "user", content: prompt },
  ];
  const attempts: Record<string, unknown>[] = [
    { max_completion_tokens: 1600, response_format: { type: "json_object" } },
    { max_completion_tokens: 1600 },
  ];
  let lastError = "The resume model did not return a cover letter.";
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
        lastError = "The resume model returned an empty cover letter.";
        continue;
      }
      lastError = payload.error?.message || `Cover letter request failed (${response.status}).`;
      if (/model/i.test(lastError) && /not found|does not exist|invalid/i.test(lastError)) break;
    }
  }
  return { error: lastError, cost: billed };
}

export async function generateCoverLetter(input: {
  resume: string;
  company: string;
  role: string;
  posting: string;
}) {
  const apiKey =
    (await prisma.apiKey.findFirst({ where: { purpose: "resume" } })) ??
    (await prisma.apiKey.findFirst({ where: { purpose: "Resume" } }));
  if (!apiKey?.value || !apiKey.model) {
    return { error: "No resume API key is configured." as const, cost: 0 };
  }

  const prompt = [
    "Write a concise cover letter for this job using only the resume.",
    "Return JSON with keys: company, role, greeting, paragraphs, closing.",
    "paragraphs is an array of 3 or 4 short first-person paragraphs.",
    "closing is the complimentary close only, such as Sincerely, and does not include the candidate name.",
    "Emphasize experience from the resume that matches the job. Do not claim work the resume does not support.",
    "",
    `Company: ${input.company || "Unknown"}`,
    `Role: ${input.role || "Unknown"}`,
    "",
    "Job description:",
    input.posting.trim() || "The job description could not be loaded. Use the company and role only.",
    "",
    "Resume JSON:",
    input.resume.trim().slice(0, 14000),
  ].join("\n");

  try {
    const result = await complete(apiKey.model, apiKey.value, prompt);
    if ("error" in result) return { error: result.error, cost: result.cost };
    let letter: ReturnType<typeof asLetter> = null;
    try {
      letter = asLetter(result.content);
    } catch {
      letter = null;
    }
    if (!letter) return { error: "The resume model returned an invalid cover letter.", cost: result.cost };
    if (!letter.company) letter.company = input.company;
    if (!letter.role) letter.role = input.role;
    return { json: JSON.stringify(letter, null, 2), cost: result.cost };
  } catch {
    return { error: "The resume model could not be reached.", cost: 0 };
  }
}
