import type { Language } from "@/lib/ai/text/languages";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { ask } from "./client";
import { estimateTokens, REQUEST_TOKENS } from "./protocol";
import { splitSentences } from "./text";

/** Splits a long text at line ends, or at sentence ends in very long lines. The pieces join up to the original. */
export function splitForRequests(text: string, language: Language, limit: number): string[] {
  const units = text.split(/(?<=\n)/).flatMap((line) => (estimateTokens(line) <= limit ? [line] : splitSentences(line, language)))
    // A "sentence" can still be too long, for example a table without any full stops.
    .flatMap((unit) => (estimateTokens(unit) <= limit ? [unit] : (unit.match(new RegExp(`[^]{1,${Math.floor(limit * 0.9)}}(?:\\s|$)|[^]{1,${Math.floor(limit * 0.9)}}`, "gu")) ?? [])));
  const parts: string[] = [];
  let size = Infinity;
  for (const unit of units) {
    const next = estimateTokens(unit);
    if (size + next > limit) {
      parts.push("");
      size = 0;
    }
    parts[parts.length - 1] += unit;
    size += next;
  }
  return parts;
}

/** Long texts are translated part by part. The layout around each part is kept by the code. */
export async function translateText(text: string, from: Language, to: Language, context: TaskContext, onDraft: (text: string) => void): Promise<string> {
  const parts = splitForRequests(text, from, REQUEST_TOKENS.translate - 50);
  let result = "";
  for (const [i, part] of parts.entries()) {
    const [, before, core, after] = /^(\s*)([^]*?)(\s*)$/.exec(part) ?? ["", "", part, ""];
    if (!/\p{L}/u.test(core)) {
      result += part;
      continue;
    }
    context.report(parts.length > 1 ? `Translating part ${i + 1} of ${parts.length}` : "Translating", parts.length > 1 ? i / parts.length : undefined);
    const done = result + before;
    const { text: translated, cut } = await ask({ kind: "translate", text: core, from, to }, context, (draft) => onDraft(done + draft));
    if (cut) throw new ToolError("The translation stopped before the end. Try again with a shorter text.");
    // Languages written without spaces do not get one between sentences either.
    result = done + translated.trim() + (/^ +$/.test(after) && (to === "zh" || to === "ja") ? "" : after);
    onDraft(result);
  }
  return result;
}
