import type { Language } from "@/lib/ai/text/languages";
import type { StudyRequest } from "@/features/study/protocol";

/** What the browser and this site's own server say to each other. Both sides import this file. */

export type Length = "short" | "medium" | "detailed";
export type Task = "write" | "clear" | "formal" | "casual" | "shorten" | "expand";
export type Form = "email" | "message" | "announcement" | "description" | "text";
export type Level = "child" | "beginner" | "student";
export type Style = "simple" | "steps" | "example" | "terms";

export type AssistantRequest =
  | { kind: "summarise"; text: string; length: Length; language: Language }
  | { kind: "actions"; sentences: string[] }
  | { kind: "write"; task: Task; form: Form; text: string; language: Language; variation: number }
  | { kind: "translate"; text: string; from: Language; to: Language }
  | { kind: "proofread"; sentences: string[]; dialect: "us" | "uk" | "in" }
  | { kind: "explain"; question: string; passage: string; level: Level; style: Style; history: { question: string; answer: string }[] }
  | StudyRequest;

/** One JSON object per line. An answer without `end` or `error` was broken off. */
export type AssistantEvent = { text: string } | { end: "complete" | "cut" } | { error: string; retryAfter?: number; /** The answer could not be read, so another try can help. */ unusable?: true };

/**
 * Most the server accepts in one request, in estimated tokens. Every token takes
 * something from the free amount of the day, and answers have to be finished within two minutes.
 */
export const REQUEST_TOKENS = { summarise: 8000, actions: 8000, write: 2000, translate: 2000, proofread: 2000, explain: 3000,
  lecture: 11_000, diagram: 3000, "viva-questions": 7000, "viva-feedback": 2500, "viva-summary": 5000, slides: 8000, "slide-details": 9000, product: 2500,
} as const satisfies Record<AssistantRequest["kind"], number>;

/** A careful guess. Chinese and Japanese need about one token per character, English one per four. */
export function estimateTokens(text: string): number {
  let sum = 0;
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    sum += code < 0x250 ? 0.27 : code >= 0x2e80 ? 1 : 0.45;
  }
  return Math.ceil(sum);
}
