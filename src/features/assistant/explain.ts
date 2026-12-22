import { prepareWriter, write, countTokens, type Message } from "@/lib/ai/text/writer";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { withoutPreamble } from "./summarise";
import { findAdditions, words } from "./text";

export type Level = "child" | "beginner" | "student";
export type Style = "simple" | "steps" | "example" | "terms";

export interface Turn {
  question: string;
  answer: string;
  /** Pasted by the visitor, when the answer is about their own text. */
  passage: string;
  /** What the model said each time it was asked. The part to trust most. */
  core: string;
  /** False when separate answers to the same question contradict each other. */
  sure: boolean;
  doubts: string[];
  /** The answer contains amounts or percentages, which small models often get wrong. */
  sums: boolean;
}

const LEVELS: Record<Level, string> = {
  child: "Explain for a 10-year-old. Use very simple words and short sentences.",
  beginner: "Explain for an adult who is new to the subject. Use everyday words and explain any special word you use.",
  student: "Explain for a student. Use the correct terms and define each one.",
};

const STYLES: Record<Style, string> = {
  simple: "Write one short paragraph of 3 or 4 sentences.",
  steps: "Explain it step by step as a numbered list of 3 to 5 steps, with one short sentence for each step.",
  example: "Write two sentences, then give one practical example from everyday life that starts with \"Example:\". At most 90 words in total.",
  terms: "First explain it in two sentences. Then list the 3 or 4 most difficult words with a simple meaning for each, one per line, starting with \"- \".",
};

const HONEST = "Be accurate and only say what you are sure of. Do not calculate anything and do not make up numbers. Do not greet, do not ask questions back.";
const PASSAGE_TOKENS = 1400;

const promptFor = (question: string, passage: string, level: Level, style: Style, core: string) =>
  passage
    ? `Text:\n${passage}\n\n${question || "Explain what this text means."} ${LEVELS[level]} ${STYLES[style]} Base the answer only on the text. If the text does not say, write that the text does not say. ${HONEST}`
    : `${question}\n\n${core ? `The short answer: ${core}\n\nExplain this short answer and stay close to it. ` : ""}${LEVELS[level]} ${STYLES[style]} ${HONEST}`;

const COMMON = new Set("the and are was were for that with its this his her they who what which been has have had their also but not can from into about when where how why does did will would more most some such than then there these those your you our one two used using way known".split(" "));
const terms = (text: string) => new Set(words(text).map((word) => word.toLowerCase()).filter((word) => word.length > 2 && !COMMON.has(word)).map((word) => word.slice(0, 6)));

/**
 * How far short answers to the same question agree, from 0 to 1, and which one
 * is closest to the others. A model that knows a subject repeats itself. One
 * that makes it up says something else each time.
 */
export function compareAnswers(question: string, answers: string[]): { agreement: number; best: string } {
  const own = terms(question);
  const sets = answers.map((answer) => new Set([...terms(answer)].filter((term) => !own.has(term))));
  const likeness = sets.map((a, i) => {
    let sum = 0;
    sets.forEach((b, j) => {
      if (i === j) return;
      const shared = [...a].filter((term) => b.has(term)).length;
      // Against the shorter one, so that a longer answer that adds a detail still agrees.
      sum += shared / Math.max(1, Math.min(a.size, b.size));
    });
    return sum / Math.max(1, sets.length - 1);
  });
  return { agreement: likeness.reduce((sum, value) => sum + value, 0) / Math.max(1, likeness.length), best: answers[likeness.indexOf(Math.max(...likeness))] ?? "" };
}

export const SURE = 0.36;

/** A short question such as "why?" only makes sense together with what came before. */
const history = (turns: Turn[]): Message[] => turns.slice(-2).flatMap(({ question, answer }): Message[] => [
  { role: "user", content: question || "Explain what this text means." },
  { role: "assistant", content: countTokens(answer) > 450 ? `${answer.slice(0, 1500)}…` : answer },
]);

export async function askSeveralTimes(question: string, turns: Turn[], context: TaskContext) {
  const answers: string[] = [];
  await prepareWriter(context);
  for (let i = 0; i < 5; i++) {
    context.report("Checking what the model knows about this", i / 5);
    const { text } = await write([...history(turns), { role: "user", content: `Answer in one short sentence: ${question}` }], { maxTokens: 44, temperature: 1, seed: 11 + i * 101 }, context);
    answers.push(text);
  }
  return compareAnswers(question, answers);
}

/** Things a model stored on this device cannot know, however sure it sounds. */
export function outOfReach(question: string): string | null {
  const years = question.match(/\b20[2-9]\d\b/g)?.map(Number) ?? [];
  if (years.some((year) => year >= 2024)) return "The model was made in early 2025 and knows little about 2024 and later years. It cannot look things up.";
  if (/\b(today|tonight|yesterday|tomorrow|right now|this (week|month|year)|latest|newest|current(ly)?|nowadays|breaking news|weather (in|forecast)|(share|stock|house|bitcoin) prices?|exchange rate)\b/i.test(question)) {
    return "This seems to be about something current. The model works without the internet and cannot look things up.";
  }
  return null;
}

export async function explain(input: { question: string; passage: string; level: Level; style: Style; turns: Turn[]; /** Answer even when unsure. */ anyway?: boolean }, context: TaskContext, onText: (text: string) => void): Promise<Turn> {
  const { question, passage, level, style, turns, anyway } = input;
  if (countTokens(passage) > PASSAGE_TOKENS) throw new ToolError("This passage is too long to explain in one go. Paste up to about 900 words, or summarise it first with AI Text Summarizer.");
  // A passage is something to go by. Without one, the model's own knowledge has to be tested first.
  const tested = passage || anyway || outOfReach(question) ? null : await askSeveralTimes(question, turns, context);
  const sure = passage !== "" || (tested !== null && tested.agreement >= SURE);
  const core = sure && tested && /[.!?]$/.test(tested.best) ? tested.best : "";
  if (!sure && !anyway) return { question, passage, answer: "", core, sure, doubts: [], sums: false };
  await prepareWriter(context);
  context.report("Writing the explanation");
  const messages: Message[] = turns.length
    ? [...history(turns), { role: "user", content: `${passage ? `The text we are talking about:\n${passage}\n\n` : ""}${question}\n\n${core ? `The short answer: ${core}\n\nExplain this short answer and stay close to it. ` : ""}${LEVELS[level]} Answer in one short paragraph of 3 or 4 sentences. ${passage ? "Base the answer only on the text. If the text does not say, write that the text does not say. " : ""}${HONEST}` }]
    : [{ role: "user", content: promptFor(question, passage, level, style, core) }];
  const { text, cut } = await write(messages, { maxTokens: 320, onText: (draft) => onText(withoutPreamble(draft)) }, context);
  let answer = withoutPreamble(text);
  // Better one sentence less than half a sentence.
  if (cut) answer = answer.replace(/([.!?])[^.!?]*$/, "$1");
  return { question, passage, answer, core, sure, doubts: passage ? findAdditions(`${passage} ${question}`, answer) : [], sums: !passage && (answer.match(/[$€£₹¥]\s?\d|\d\s?(?:%|percent|dollars|euros|pounds|rupees)/g)?.length ?? 0) > 1 };
}
