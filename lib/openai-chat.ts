export type ChatPayload = {
  error?: { message?: string };
  choices?: Array<{ message?: { content?: string } }>;
  usage?: {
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
  service_tier?: string;
};

export function modelCandidates(model: string) {
  const trimmed = model.trim();
  const slug = trimmed.toLowerCase().replace(/[\s_]+/g, "-");
  return [...new Set([slug, trimmed])];
}

export function isInvalidModelError(message: string) {
  return /invalid model id|model_not_found|does not exist|model .*not found/i.test(message);
}

function isDisallowedServiceTier(message: string) {
  return /service_tier/i.test(message) && /not allowed|invalid service_tier/i.test(message);
}

async function postChat(apiKey: string, body: Record<string, unknown>) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    cache: "no-store",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as ChatPayload;
  return { ok: response.ok, status: response.status, payload };
}

export async function chatCompletion(apiKey: string, body: Record<string, unknown>) {
  const first = await postChat(apiKey, body);
  if (first.ok) return first;
  const message = first.payload.error?.message ?? "";
  if (body.service_tier === "default" || !isDisallowedServiceTier(message)) return first;
  return postChat(apiKey, { ...body, service_tier: "default" });
}
