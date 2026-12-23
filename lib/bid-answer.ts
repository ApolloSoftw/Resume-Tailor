import { apiKeyFor } from "@/lib/api-key";
import { chatCompletion, isInvalidModelError, modelCandidates } from "@/lib/openai-chat";
import { resumeCost, roundCost } from "@/lib/resume-generate";

function plainAnswer(content: string) {
  return content.replace(/^```(?:text|markdown)?\s*/i, "").replace(/```$/, "").trim();
}

async function complete(model: string, apiKey: string, prompt: string) {
  const messages = [
    {
      role: "system",
      content:
        "You answer one job application question in the candidate's voice. Use only the resume and job description. Do not invent employers, titles, dates, degrees, or tools. Return only the answer text.",
    },
    { role: "user", content: prompt },
  ];
  const attempts: Record<string, unknown>[] = [
    { max_completion_tokens: 800 },
    { max_completion_tokens: 800 },
  ];
  let lastError = "The QA model did not return an answer.";
  let billed = 0;

  for (const modelId of modelCandidates(model)) {
    for (const extra of attempts) {
      const result = await chatCompletion(apiKey, { model: modelId, messages, ...extra });
      const payload = result.payload;
      if (result.ok) {
        billed = roundCost(billed + resumeCost(modelId, payload.usage ?? null, null, payload.service_tier));
        const content = plainAnswer(payload.choices?.[0]?.message?.content ?? "");
        if (content) return { content, cost: billed };
        lastError = "The QA model returned an empty answer.";
        continue;
      }
      lastError = payload.error?.message || `QA model request failed (${result.status}).`;
      if (isInvalidModelError(lastError)) break;
    }
    if (!isInvalidModelError(lastError)) return { error: lastError, cost: billed };
  }
  return { error: lastError, cost: billed };
}

export async function generateBidAnswer(input: {
  question: string;
  resume: string;
  company: string;
  role: string;
  posting: string;
  accountId?: string;
}) {
  const apiKey = await apiKeyFor("QA", input.accountId ?? "");
  if (!apiKey?.value || !apiKey.model) {
    return { error: "No QA API key is configured." as const, cost: 0 };
  }

  const prompt = [
    "Write a concise first-person answer for this application question.",
    "Base it on the resume. Use the job description only to choose which true experience to emphasize.",
    "If the resume does not support a claim, do not make that claim.",
    "",
    `Question: ${input.question.trim()}`,
    "",
    `Company: ${input.company || "Unknown"}`,
    `Role: ${input.role || "Unknown"}`,
    "",
    "Job description:",
    input.posting.trim() || "The job description could not be loaded. Answer from the resume and role only.",
    "",
    "Resume:",
    input.resume.trim().slice(0, 12000) || "No resume was provided.",
  ].join("\n");

  try {
    const result = await complete(apiKey.model, apiKey.value, prompt);
    if ("error" in result) return { error: result.error, cost: result.cost };
    return { answer: result.content, cost: result.cost };
  } catch {
    return { error: "The QA model could not be reached." as const, cost: 0 };
  }
}
