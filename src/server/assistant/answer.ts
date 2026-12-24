import type { Prompt } from "./prompts";

/** Why an answer for code cannot be used. For the log, so it says nothing about the content. */
export type Fault = "cut off" | "no JSON" | "broken JSON" | "parts missing" | "declined";

/**
 * Mends the slips that AIs make in JSON and that leave no doubt about what was meant:
 * line breaks and tabs inside a text, a comma after the last item, and a backslash
 * before a sign that needs none, which happens when a text holds code.
 */
export function mendJson(json: string): string {
  let out = "";
  let inside = false;
  for (let i = 0; i < json.length; i++) {
    const char = json[i];
    if (inside && char === "\\") {
      const next = json[++i] ?? "";
      if (/["\\/bfnrt]/.test(next) || (next === "u" && /^[\da-f]{4}/i.test(json.slice(i + 1)))) out += char + next;
      else if (next === "'" || next === "`") out += next;
      else {
        out += "\\\\";
        i--;
      }
    } else if (char === '"') {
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

/** An object with one list of objects, without the item in which it was cut off. */
export function closeJson(json: string): string | null {
  const open: string[] = [];
  let inside = false;
  let end = 0;
  for (let i = 0; i < json.length; i++) {
    const char = json[i];
    if (inside && char === "\\") i++;
    else if (char === '"') inside = !inside;
    else if (inside) continue;
    else if (char === "{" || char === "[") open.push(char);
    else if (char === "}" || char === "]") {
      open.pop();
      if (char === "}" && open.join("") === "{[") end = i + 1;
    }
  }
  return end ? `${json.slice(0, end)}]}` : null;
}

const isEmptyPlan = (value: unknown) => typeof value === "object" && value !== null && ["nodes", "slides", "questions"].some((key) => {
  const list = (value as Record<string, unknown>)[key];
  return Array.isArray(list) && !list.length;
});

/** Reads the JSON object in an answer, which may have words or a code fence around it. `cut` tells that the room for the answer ran out. */
export function readAnswer(text: string, { list, json, partial }: Pick<Prompt, "list" | "json" | "partial">, cut = false): { value: string } | { fault: Fault } {
  const start = text.indexOf("{");
  // Asked for something unsuitable, the AI is told to decline in a sentence or with empty lists.
  if (start < 0) return { fault: cut ? "cut off" : json && text.trim() ? "declined" : "no JSON" };
  let found = parse(text.slice(start, text.lastIndexOf("}") + 1));
  if (found === undefined && partial && cut) found = parse(closeJson(text.slice(start)) ?? "");
  if (found === undefined) return { fault: cut ? "cut off" : "broken JSON" };
  if (json) {
    const value = json(found);
    if (value) return { value: JSON.stringify(value) };
    return { fault: cut ? "cut off" : isEmptyPlan(found) ? "declined" : "parts missing" };
  }
  const items = list && (found as Record<string, unknown> | null)?.[list];
  return Array.isArray(items) ? { value: JSON.stringify({ [list!]: items }) } : { fault: cut ? "cut off" : "parts missing" };
}
