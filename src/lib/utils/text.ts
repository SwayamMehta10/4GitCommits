export function clamp(value: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, value));
}

export function clampPercentage(value: number) {
  return Math.round(clamp(value, 0, 100));
}

export function slugify(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function canonicalize(value: string) {
  return value
    .toLowerCase()
    .replace(/\b(the|a|an|for|to|of|on|with|and|by|still)\b/g, " ")
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function unique<T>(items: T[]) {
  return [...new Set(items)];
}

export function firstSentence(value: string) {
  const [sentence] = value.split(/(?<=[.!?])\s+/);
  return sentence.trim();
}

export function extractJsonObject(value: string) {
  const fenced = value.match(/```json\s*([\s\S]*?)```/i);
  if (fenced?.[1]) {
    return fenced[1].trim();
  }

  const firstBrace = value.indexOf("{");
  const lastBrace = value.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace !== -1 && lastBrace > firstBrace) {
    return value.slice(firstBrace, lastBrace + 1);
  }

  throw new Error("No JSON object found in model response.");
}

export function sortByDate<T>(items: T[], selector: (item: T) => string) {
  return [...items].sort(
    (left, right) =>
      new Date(selector(left)).getTime() - new Date(selector(right)).getTime()
  );
}

export function percentage(value: number) {
  return `${Math.round(value * 100)}%`;
}
