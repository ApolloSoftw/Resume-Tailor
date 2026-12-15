export type EngineerRole = "full stack" | "devops" | "ai" | "qa";

const ROLE_CHECKS: { role: EngineerRole; title: RegExp; text: RegExp }[] = [
  {
    role: "qa",
    title: /\b(qa|quality assurance|sdet|test engineer|quality engineer|engineer in test)\b/i,
    text: /\b(qa engineer|quality assurance engineer|sdet|software development engineer in test|engineer in test)\b/i,
  },
  {
    role: "devops",
    title: /\b(devops|dev[\s-]?ops|site reliability|\bsre\b|cloud engineer|infrastructure engineer)\b/i,
    text: /\b(devops engineer|site reliability engineer|\bsre\b|cloud engineer|infrastructure engineer)\b/i,
  },
  {
    role: "ai",
    title: /\b(ai engineer|machine learning|ml engineer|\bllm\b|applied ai|generative ai)\b/i,
    text: /\b(ai engineer|machine learning engineer|ml engineer)\b/i,
  },
  {
    role: "full stack",
    title:
      /\b(full[\s-]?stack|front[\s-]?end|back[\s-]?end|software engineer|software developer|application engineer|application developer|web developer|web engineer)\b/i,
    text: /\b(full[\s-]?stack engineer|front[\s-]?end engineer|back[\s-]?end engineer|software engineer|application engineer)\b/i,
  },
];

const SKILL_NAMES: Record<EngineerRole, string[]> = {
  "full stack": ["full stack software engineer"],
  devops: ["devops engineer"],
  ai: ["ai engineer"],
  qa: ["qa engineer"],
};

function normalizeName(value: string) {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, " ");
}

const NEAREST_TERMS: { role: EngineerRole; weight: number; pattern: RegExp }[] = [
  { role: "qa", weight: 4, pattern: /\b(qa|sdet|quality assurance|quality engineer|test engineer|test automation|manual tester)\b/gi },
  { role: "qa", weight: 2, pattern: /\b(selenium|cypress|regression|test cases?)\b/gi },
  { role: "devops", weight: 4, pattern: /\b(devops|site reliability|\bsre\b|infrastructure|platform engineer|cloud engineer|systems engineer|security engineer|network engineer)\b/gi },
  { role: "devops", weight: 2, pattern: /\b(kubernetes|\bk8s\b|terraform|ansible|jenkins|docker|ci\/cd|observability|data pipeline|\betl\b|airflow)\b/gi },
  { role: "ai", weight: 4, pattern: /\b(machine learning|artificial intelligence|\bllm\b|generative ai|data scientist|deep learning|\bnlp\b)\b/gi },
  { role: "ai", weight: 2, pattern: /\b(pytorch|tensorflow|neural network|prompt engineering)\b/gi },
  { role: "full stack", weight: 3, pattern: /\b(react|angular|vue|javascript|typescript|node\.?js|frontend|front end|backend|back end|full stack|web app|mobile|\bios\b|android)\b/gi },
  { role: "full stack", weight: 2, pattern: /\b(\bjava\b|python|\bsql\b|spring|django|ruby|c#|\.net)\b/gi },
];

const TITLE_HINTS: { role: EngineerRole; pattern: RegExp }[] = [
  { role: "qa", pattern: /\b(test|testing|quality|qa|sdet)\b/i },
  { role: "devops", pattern: /\b(security|network|systems|infrastructure|cloud|platform|reliability|data engineer)\b/i },
  { role: "ai", pattern: /\b(machine learning|data scientist|research scientist|artificial intelligence|\bai\b|\bml\b|llm)\b/i },
  { role: "full stack", pattern: /\b(mobile|ios|android|web|application|frontend|backend|software|programmer|developer)\b/i },
];

export function classifyEngineerRole(title: string, description = "") {
  const heading = title.trim();
  const fromTitle = ROLE_CHECKS.find((item) => item.title.test(heading));
  if (fromTitle) return fromTitle.role;
  const body = description.trim();
  if (!body) return null;
  return ROLE_CHECKS.find((item) => item.text.test(body))?.role ?? null;
}

function cappedHits(text: string, pattern: RegExp) {
  return Math.min(text.match(pattern)?.length ?? 0, 3);
}

export function nearestEngineerRole(title: string, description = ""): EngineerRole {
  const text = `${title}\n${description}`;
  const scores: Record<EngineerRole, number> = { qa: 0, devops: 0, ai: 0, "full stack": 0 };
  for (const hint of TITLE_HINTS) {
    if (hint.pattern.test(title)) scores[hint.role] += 5;
  }
  for (const item of NEAREST_TERMS) {
    scores[item.role] += item.weight * cappedHits(text, item.pattern);
  }
  const order: EngineerRole[] = ["qa", "devops", "ai", "full stack"];
  const best = order.reduce((top, role) => (scores[role] > scores[top] ? role : top));
  return scores[best] > 0 ? best : "full stack";
}

export function resolveEngineerRole(title: string, description = ""): EngineerRole {
  return classifyEngineerRole(title, description) ?? nearestEngineerRole(title, description);
}

function skillNameScore(skillName: string, expected: string) {
  const ignore = new Set(["engineer"]);
  const left = new Set(normalizeName(skillName).split(" ").filter((word) => word && !ignore.has(word)));
  const right = expected.split(" ").filter((word) => word && !ignore.has(word));
  return right.reduce((score, word) => score + (left.has(word) ? 1 : 0), 0);
}

export function techSkillForRole<T extends { id: string; name: string }>(
  skills: T[],
  role: EngineerRole | null,
) {
  if (!role || skills.length === 0) return null;
  const expected = SKILL_NAMES[role][0];
  const names = new Set(SKILL_NAMES[role]);
  const exact = skills.find((skill) => names.has(normalizeName(skill.name)));
  if (exact) return exact;
  return skills.reduce((closest, skill) =>
    skillNameScore(skill.name, expected) > skillNameScore(closest.name, expected) ? skill : closest,
  );
}
