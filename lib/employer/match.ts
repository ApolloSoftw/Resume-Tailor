const TITLE_STOP = new Set(["a", "an", "and", "at", "for", "in", "of", "on", "or", "the", "to", "with"]);
const DESC_STOP = new Set([
  ...TITLE_STOP,
  "our",
  "you",
  "your",
  "we",
  "will",
  "this",
  "that",
  "are",
  "is",
  "be",
  "as",
  "by",
  "from",
  "have",
  "has",
  "their",
  "they",
  "about",
  "role",
  "job",
  "team",
  "work",
  "including",
  "using",
  "across",
]);

export type MatchQuery = {
  title: string;
  location: string;
  description: string;
  requisitionId: string;
};

export type MatchJob = MatchQuery & {
  url: string;
  company: string;
};

function normalizeTitle(value: string) {
  return value
    .toLowerCase()
    .replace(/\([^)]*\)/g, " ")
    .replace(/&/g, " and ")
    .replace(/\bsr\.?\b/g, "senior")
    .replace(/\bjr\.?\b/g, "junior")
    .replace(/[^a-z0-9+#]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function tokens(value: string, stop: Set<string>) {
  return normalizeTitle(value)
    .split(" ")
    .filter((token) => token.length >= 2 && !stop.has(token));
}

function jaccard(left: string[], right: string[]) {
  const a = new Set(left);
  const b = new Set(right);
  if (!a.size || !b.size) return 0;
  let shared = 0;
  for (const token of a) if (b.has(token)) shared += 1;
  return shared / (a.size + b.size - shared);
}

function region(value: string) {
  const lower = value.toLowerCase().replace(/\./g, " ");
  let country = "";
  if (/\b(us|usa|united states)\b/.test(lower)) country = "us";
  else if (/\b(uk|united kingdom|great britain)\b/.test(lower)) country = "uk";
  else if (/\bcanada\b/.test(lower)) country = "ca";
  else if (/\bgermany\b/.test(lower)) country = "de";
  else if (/\bfrance\b/.test(lower)) country = "fr";
  else if (/\bindia\b/.test(lower)) country = "in";
  else if (/\baustralia\b/.test(lower)) country = "au";
  else if (/\bireland\b/.test(lower)) country = "ie";
  const specific = new Set(
    lower
      .split(/[^a-z]+/)
      .filter(
        (token) =>
          token.length >= 3 &&
          !DESC_STOP.has(token) &&
          !["usa", "united", "states", "kingdom", "remote", "hybrid", "onsite", "on", "site"].includes(token),
      ),
  );
  return { country, specific };
}

export function locationsConflict(left: string, right: string) {
  if (!left.trim() || !right.trim()) return false;
  const a = region(left);
  const b = region(right);
  if (a.country && b.country && a.country !== b.country) return true;
  if (!a.specific.size || !b.specific.size) return false;
  for (const token of a.specific) if (b.specific.has(token)) return false;
  return true;
}

export function scoreJobMatch(query: MatchQuery, job: MatchJob) {
  const queryReq = query.requisitionId.toLowerCase().replace(/[^a-z0-9]/g, "");
  const jobReq = job.requisitionId.toLowerCase().replace(/[^a-z0-9]/g, "");
  if (queryReq && jobReq) return queryReq === jobReq ? 1 : 0;
  if (locationsConflict(query.location, job.location)) return 0;

  const queryTitle = tokens(query.title, TITLE_STOP);
  const jobTitle = tokens(job.title, TITLE_STOP);
  if (!queryTitle.length || !jobTitle.length) return 0;
  const titleScore = normalizeTitle(query.title) === normalizeTitle(job.title) ? 1 : jaccard(queryTitle, jobTitle);
  const queryDesc = tokens(query.description, DESC_STOP).slice(0, 80);
  const jobDesc = tokens(job.description, DESC_STOP).slice(0, 80);
  if (queryDesc.length < 8 || jobDesc.length < 8) return titleScore;
  return titleScore * 0.7 + jaccard(queryDesc, jobDesc) * 0.3;
}

export function selectJobMatches(query: MatchQuery, jobs: MatchJob[]) {
  const ranked = jobs
    .map((job) => ({ job, score: scoreJobMatch(query, job) }))
    .filter((item) => item.score >= 0.72 && item.job.url)
    .sort((left, right) => right.score - left.score);

  if (!ranked.length) return [];
  const best = ranked[0].score;
  const close = ranked.filter((item) => best - item.score < 0.08);
  return close.length === 1 ? [close[0].job] : close.map((item) => item.job);
}
