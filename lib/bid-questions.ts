export function splitBidQuestions(raw: string) {
  const text = raw.replace(/\r\n/g, "\n").trim();
  if (!text) return [];

  const lines = text
    .split("\n")
    .map((line) => line.replace(/^\s*(?:\d+[\.\)\:]|[-*•])\s+/, "").trim())
    .filter(Boolean);
  if (lines.length > 1) return lines.slice(0, 20).map((line) => line.slice(0, 2000));

  const single = (lines[0] || text).slice(0, 2000);
  const parts = single
    .split(/(?<=\?)\s+(?=\S)/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  if (parts.length > 1) return parts.slice(0, 20).map((part) => part.slice(0, 2000));
  return [single];
}
