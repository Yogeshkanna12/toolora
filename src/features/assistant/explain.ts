import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { ask } from "./client";
import { estimateTokens, REQUEST_TOKENS, type Level, type Style } from "./protocol";
import { withoutPreamble } from "./summarise";
import { findAdditions } from "./text";

export type { Level, Style };

export interface Turn {
  question: string;
  answer: string;
  /** Pasted by the visitor, when the answer is about their own text. */
  passage: string;
  /** False when the question is about something the model cannot know. */
  sure: boolean;
  doubts: string[];
  /** The answer contains amounts or percentages, which language models can get wrong. */
  sums: boolean;
}

const PASSAGE_TOKENS = 2200;

/** A short question such as "why?" only makes sense together with what came before. */
const history = (turns: Turn[]) => turns.slice(-2).map(({ question, answer }) => ({ question, answer: answer.length > 700 ? `${answer.slice(0, 700)}…` : answer }));

/** Things the model cannot know, however sure it sounds. */
export function outOfReach(question: string): string | null {
  const years = question.match(/\b20[2-9]\d\b/g)?.map(Number) ?? [];
  if (years.some((year) => year >= 2025)) return "The AI knows little about 2025 and later years, and it cannot look things up.";
  if (/\b(today|tonight|yesterday|tomorrow|right now|this (week|month|year)|latest|newest|current(ly)?|nowadays|breaking news|weather (in|forecast)|(share|stock|house|bitcoin) prices?|exchange rate)\b/i.test(question)) {
    return "This seems to be about something current. The AI knows little about anything after January 2025 and cannot look things up.";
  }
  return null;
}

export async function explain(input: { question: string; passage: string; level: Level; style: Style; turns: Turn[]; /** Answer even when it cannot know. */ anyway?: boolean }, context: TaskContext, onText: (text: string) => void): Promise<Turn> {
  const { question, passage, level, style, turns, anyway } = input;
  if (estimateTokens(passage) > Math.min(PASSAGE_TOKENS, REQUEST_TOKENS.explain)) throw new ToolError("This passage is too long to explain in one go. Paste up to about 1,300 words, or summarise it first with AI Text Summarizer.");
  const sure = passage !== "" || outOfReach(question) === null;
  if (!sure && !anyway) return { question, passage, answer: "", sure, doubts: [], sums: false };
  context.report("Writing the explanation");
  const { text, cut } = await ask({ kind: "explain", question, passage, level, style, history: history(turns) }, context, (draft) => onText(withoutPreamble(draft)));
  let answer = withoutPreamble(text);
  // Better one sentence less than half a sentence.
  if (cut) answer = answer.replace(/([.!?])[^.!?]*$/, "$1");
  return { question, passage, answer, sure, doubts: passage ? findAdditions(`${passage} ${question}`, answer) : [], sums: !passage && (answer.match(/[$€£₹¥]\s?\d|\d\s?(?:%|percent|dollars|euros|pounds|rupees)/g)?.length ?? 0) > 1 };
}
