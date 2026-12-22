import type { Language } from "@/lib/ai/text/languages";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { ask, askJson } from "./client";
import { estimateTokens, REQUEST_TOKENS, type Length } from "./protocol";
import { countWords, findAdditions, isAction, pickKeySentences, toSentences, type Sentence } from "./text";

export type { Length };

export interface Summary {
  length: Length;
  text: string;
  /** Sentences quoted from the original. */
  points: string[];
  actions: string[];
  notes: string[];
  /** Figures and names that are in the summary but not in the text. */
  doubts: string[];
  words: number;
}

/** Models like to announce what they are about to do. */
export const withoutPreamble = (text: string) =>
  text.replace(/^\s*(?:sure|okay|ok|certainly|of course|here(?:['’]s| is| are)|below is|the (?:text|summary) is)\b[^\n]{0,140}:\s*\n+/i, "").replace(/\n+(?:do you want|would you like|let me know|does that|is there anything)[^\n]*\s*$/i, "").trim();

const join = (sentences: Sentence[]) => sentences.map(({ text }, i) => (i && sentences[i - 1].block !== sentences[i].block ? "\n" : i ? " " : "") + text).join("");

/** The sentences that say most, as many as fit in one request. */
function fit(sentences: Sentence[], limit: number): Sentence[] {
  const sizes = sentences.map(({ text }) => estimateTokens(text) + 1);
  if (sizes.reduce((sum, size) => sum + size, 0) <= limit) return sentences;
  let used = 0;
  let seen = 0;
  const largest = Math.max(...sizes);
  return pickKeySentences(sentences, (chosen) => {
    for (; seen < chosen.length; seen++) used += sizes[chosen[seen]];
    return used >= limit - Math.min(largest, limit / 4);
  }).map((index) => sentences[index]).filter((_, i, list) => list.slice(0, i + 1).reduce((sum, { text }) => sum + estimateTokens(text) + 1, 0) <= limit);
}

/** English tasks are recognised by rules. For other languages the AI points at sentences, and the code quotes them. */
async function findActions(sentences: Sentence[], language: Language, context: TaskContext): Promise<string[]> {
  if (language === "en") return sentences.filter(({ text }) => isAction(text)).map(({ text }) => text);
  const { numbers } = await askJson<{ numbers: number[] }>({ kind: "actions", sentences: sentences.map(({ text }) => text).slice(0, 300) }, context);
  return [...new Set(numbers)].sort((a, b) => a - b).flatMap((number) => sentences[number]?.text ?? []);
}

export async function summarise(text: string, length: Length, language: Language, context: TaskContext, onDraft: (draft: Partial<Summary>) => void): Promise<Summary> {
  const all = toSentences(text, language);
  const total = countWords(text);
  if (total < 40 || all.length < 2) throw new ToolError("This text is already short. Add at least a few sentences, about 40 words, to summarise.");
  const notes: string[] = [];
  const count = { short: 3, medium: 5, detailed: 8 }[length];
  const points = pickKeySentences(all, (chosen) => chosen.length >= Math.min(count, Math.ceil(all.length / 2))).map((index) => all[index].text);
  // Numbering the sentences for the task search takes room too.
  const read = fit(all, REQUEST_TOKENS.summarise - 300);
  if (!read.length) throw new ToolError("This text has no separate sentences that fit in one request. Add full stops or line breaks, or use a shorter text.");
  if (read.length < all.length) notes.push(`This is a long text. The AI read the ${read.length} sentences that say most, out of ${all.length}. Details in the others are not covered.`);
  const quotes = { length, points, actions: language === "en" ? (await findActions(all, language, context)).slice(0, 12) : [], words: total };
  onDraft({ ...quotes, notes });

  context.report("Writing the summary");
  const { text: raw, cut } = await ask({ kind: "summarise", text: join(read), length, language }, context, (draft) => onDraft({ ...quotes, notes, text: withoutPreamble(draft) }));
  // At the length limit the last sentence or line is unfinished. Better one less than half of one.
  const whole = cut ? (length === "detailed" ? raw.replace(/\n[^\n]*$/, "") : raw.replace(/([.!?。！？।؟])[^.!?。！？।؟]*$/, "$1")) : raw;
  // A list in the text can bring its own marks along: "- - Use".
  const summary = withoutPreamble(whole).replace(/^(\s*[-*•] +)(?:[-*•] +)+/gm, "$1");
  onDraft({ ...quotes, notes, text: summary });
  if (language !== "en") {
    context.report("Looking for things to do");
    try {
      quotes.actions = (await findActions(read, language, context)).slice(0, 12);
    } catch {
      if (context.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      notes.push("The search for things to do did not finish, so that list is missing.");
    }
  }
  return { ...quotes, text: summary, notes, doubts: onlySafe(findAdditions(text, summary), language) };
}

/** Capital letters mark names in English. In German every noun has one, so there only figures count. */
export const onlySafe = (items: string[], language: Language) => (language === "en" ? items : items.filter((item) => /\d/.test(item)));
