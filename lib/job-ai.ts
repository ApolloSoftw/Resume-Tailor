import { prisma } from "@/lib/prisma";

export type AiJobFacts = {
  platform: string;
  company: string;
  role: string;
  originalJobLink: string;
  jobPlatformLink: string;
  stack: string[];
  postedDate: string | null;
  remote: string;
  securityClearance: string;
};

type ChatResult = { content: string } | { error: string };

function asText(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function asStack(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => asText(item)).filter(Boolean).slice(0, 12);
}

function parseFacts(content: string): AiJobFacts | null {
  const json = content.replace(/^```json\s*/i, "").replace(/```$/, "").trim();
  try {
    const data = JSON.parse(json) as Record<string, unknown>;
    return {
      platform: asText(data.platform),
      company: asText(data.company),
      role: asText(data.role),
      originalJobLink: asText(data.originalJobLink),
      jobPlatformLink: asText(data.jobPlatformLink),
      stack: asStack(data.stack),
      postedDate: asText(data.postedDate) || null,
      remote: asText(data.remote),
      securityClearance: asText(data.securityClearance),
    };
  } catch {
    return null;
  }
}

function modelCandidates(model: string) {
  const trimmed = model.trim();
  const slug = trimmed.toLowerCase().replace(/[\s_]+/g, "-");
  return [...new Set([trimmed, slug])];
}

async function complete(model: string, apiKey: string, prompt: string): Promise<ChatResult> {
  const messages = [
    {
      role: "system",
      content:
        "Extract job posting facts and return only JSON. Do not invent a job URL. originalJobLink must be the employer's own job posting (careers page or ATS such as Greenhouse, Lever, Ashby, Workday) when that URL is present in the content. A company homepage, a LinkedIn company page, and the job platform URL are not the original job link. If the original posting URL is not in the content, use an empty string.",
    },
    { role: "user", content: prompt },
  ];

  const attempts: Record<string, unknown>[] = [
    { temperature: 0, max_completion_tokens: 700, response_format: { type: "json_object" } },
    { max_completion_tokens: 700 },
  ];

  let lastError = "The job gather model did not return a result.";

  for (const modelId of modelCandidates(model)) {
    for (const extra of attempts) {
      const response = await fetch("https://api.openai.com/v1/chat/completions", {
        method: "POST",
        cache: "no-store",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: modelId,
          messages,
          ...extra,
        }),
      });

      const payload = (await response.json()) as {
        error?: { message?: string };
        choices?: Array<{ message?: { content?: string } }>;
      };

      if (response.ok) {
        const content = payload.choices?.[0]?.message?.content ?? "";
        if (content) return { content };
        lastError = "The job gather model returned an empty response.";
        continue;
      }

      lastError = payload.error?.message || `Job gather model request failed (${response.status}).`;
      if (/model/i.test(lastError) && /not found|does not exist|invalid/i.test(lastError)) {
        break;
      }
    }
  }

  return { error: lastError };
}

export async function extractJobFacts(input: {
  pastedUrl: string;
  isPlatform: boolean;
  pageContext: string;
}): Promise<{ facts: AiJobFacts | null; error: string | null }> {
  const apiKey =
    (await prisma.apiKey.findFirst({ where: { purpose: "jobgather" } })) ??
    (await prisma.apiKey.findFirst({ where: { purpose: "job gather" } }));

  if (!apiKey?.value || !apiKey.model) {
    return { facts: null, error: "No job gather API key is configured." };
  }

  const prompt = [
    `Pasted URL: ${input.pastedUrl}`,
    input.isPlatform
      ? "This pasted URL is a job platform link. originalJobLink must be the employer's apply link, not the platform page. Leave jobPlatformLink empty."
      : "This pasted URL is the original job link unless the content shows a separate job platform URL.",
    "Return JSON with keys: platform, company, role, originalJobLink, jobPlatformLink, stack, postedDate, remote, securityClearance.",
    "stack is an array of technology names. postedDate is an ISO date when known, otherwise an empty string.",
    "remote is one of: Fully remote, Hybrid, On-site, Not specified.",
    "securityClearance is one of: Not required, Required, TS/SCI required, Top Secret required, Mentioned.",
    "",
    input.pageContext.slice(0, 18000),
  ].join("\n");

  try {
    const result = await complete(apiKey.model, apiKey.value, prompt);
    if ("error" in result) return { facts: null, error: result.error };
    const facts = parseFacts(result.content);
    if (!facts) return { facts: null, error: "The job gather model returned invalid JSON." };
    return { facts, error: null };
  } catch {
    return { facts: null, error: "The job gather model could not be reached." };
  }
}
