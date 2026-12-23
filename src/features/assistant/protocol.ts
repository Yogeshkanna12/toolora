import type { Language } from "@/lib/ai/text/languages";

/** What the browser and Toolora's own server say to each other. Both sides import this file. */

export type Length = "short" | "medium" | "detailed";
export type Task = "write" | "clear" | "formal" | "casual" | "shorten" | "expand";
export type Form = "email" | "message" | "announcement" | "description" | "text";
export type Level = "easy" | "beginner" | "student";
export type Style = "simple" | "steps" | "example" | "terms";

export type AssistantRequest =
  | { kind: "summarise"; text: string; length: Length; language: Language }
  | { kind: "actions"; sentences: string[] }
  | { kind: "write"; task: Task; form: Form; text: string; language: Language; variation: number }
  | { kind: "translate"; text: string; from: Language; to: Language }
  | { kind: "proofread"; sentences: string[]; dialect: "us" | "uk" | "in" }
  | { kind: "explain"; question: string; passage: string; level: Level; style: Style; history: { question: string; answer: string }[] };

/** One JSON object per line. An answer without `end` or `error` was broken off. */
export type AssistantEvent = { text: string } | { end: "complete" | "cut" } | { error: string; retryAfter?: number };

/**
 * Most the server accepts in one request, in estimated tokens. The free plan counts
 * requests per day more strictly than their size, so a few large ones are better
 * than many small ones. Answers have to be finished within a minute.
 */
export const REQUEST_TOKENS = { summarise: 20_000, actions: 20_000, write: 2000, translate: 4000, proofread: 3000, explain: 3000 } as const satisfies Record<AssistantRequest["kind"], number>;

/** A careful guess. Chinese and Japanese need about one token per character, English one per four. */
export function estimateTokens(text: string): number {
  let sum = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    sum += code < 0x250 ? 0.27 : code >= 0x2e80 ? 1 : 0.45;
  }
  return Math.ceil(sum);
}
