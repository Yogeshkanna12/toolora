import type { Prompt } from "./prompts";

/** Why an answer for code cannot be used. For the log, so it says nothing about the content. */
export type Fault = "cut off" | "no JSON" | "broken JSON" | "parts missing" | "declined";

/**
 * Mends the slips that AIs make in JSON and that leave no doubt about what was meant:
 * line breaks and tabs inside a text, and a comma after the last item.
 */
export function mendJson(json: string): string {
  let out = "";
  let inside = false;
  for (let i = 0; i < json.length; i++) {
    const char = json[i];
    if (inside && char === "\\") out += char + (json[++i] ?? "");
    else if (char === '"') {
      inside = !inside;
      out += char;
    } else if (inside && char < " ") out += JSON.stringify(char).slice(1, -1);
    else if (inside || char !== "," || !/^\s*[\]}]/.test(json.slice(i + 1, i + 200))) out += char;
  }
  return out;
}

const parse = (json: string): unknown => {
  try {
    return JSON.parse(json);
  } catch {
    try {
      return JSON.parse(mendJson(json));
    } catch {
      return undefined;
    }
  }
};

const isEmptyPlan = (value: unknown) => typeof value === "object" && value !== null && ["nodes", "slides", "questions"].some((key) => {
  const list = (value as Record<string, unknown>)[key];
  return Array.isArray(list) && !list.length;
});

/** Reads the JSON object in an answer, which may have words or a code fence around it. `cut` tells that the room for the answer ran out. */
export function readAnswer(text: string, { list, json }: Pick<Prompt, "list" | "json">, cut = false): { value: string } | { fault: Fault } {
  const start = text.indexOf("{");
  // Asked for something unsuitable, the AI is told to decline in a sentence or with empty lists.
  if (start < 0) return { fault: cut ? "cut off" : json && text.trim() ? "declined" : "no JSON" };
  const found = parse(text.slice(start, text.lastIndexOf("}") + 1));
  if (found === undefined) return { fault: cut ? "cut off" : "broken JSON" };
  if (json) {
    const value = json(found);
    if (value) return { value: JSON.stringify(value) };
    return { fault: cut ? "cut off" : isEmptyPlan(found) ? "declined" : "parts missing" };
  }
  const items = list && (found as Record<string, unknown> | null)?.[list];
  return Array.isArray(items) ? { value: JSON.stringify({ [list!]: items }) } : { fault: cut ? "cut off" : "parts missing" };
}
