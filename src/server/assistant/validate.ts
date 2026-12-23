import { LANGUAGES } from "@/lib/ai/text/languages";
import { estimateTokens, REQUEST_TOKENS, type AssistantRequest } from "@/features/assistant/protocol";
import { parseStudy, sizeOf } from "./study";

const isText = (value: unknown): value is string => typeof value === "string";
const isFilled = (value: unknown): value is string => isText(value) && value.trim() !== "";
const oneOf = (value: unknown, ...options: string[]) => isText(value) && options.includes(value);
const isLanguage = (value: unknown) => isText(value) && Object.hasOwn(LANGUAGES, value);
const isSentences = (value: unknown): value is string[] => Array.isArray(value) && value.length > 0 && value.length <= 300 && value.every(isFilled);

/** Checks everything that came from outside. Returns a new object, so nothing unknown gets through. */
export function parseRequest(body: unknown): AssistantRequest | "invalid" | "too long" {
  if (typeof body !== "object" || body === null) return "invalid";
  const it = body as Record<string, unknown>;
  let request: AssistantRequest;
  let size: string;
  if (it.kind === "summarise" && isFilled(it.text) && oneOf(it.length, "short", "medium", "detailed") && isLanguage(it.language)) {
    const { kind, text, length, language } = it as Extract<AssistantRequest, { kind: "summarise" }>;
    request = { kind, text, length, language };
    size = text;
  } else if (it.kind === "actions" && isSentences(it.sentences)) {
    request = { kind: "actions", sentences: it.sentences };
    size = it.sentences.join(" ");
  } else if (it.kind === "write" && isFilled(it.text) && oneOf(it.task, "write", "clear", "formal", "casual", "shorten", "expand") && oneOf(it.form, "email", "message", "announcement", "description", "text") && isLanguage(it.language) && Number.isInteger(it.variation) && (it.variation as number) >= 0 && (it.variation as number) < 10) {
    const { kind, task, form, text, language, variation } = it as Extract<AssistantRequest, { kind: "write" }>;
    request = { kind, task, form, text, language, variation };
    size = text;
  } else if (it.kind === "translate" && isFilled(it.text) && isLanguage(it.from) && isLanguage(it.to) && it.from !== it.to) {
    const { kind, text, from, to } = it as Extract<AssistantRequest, { kind: "translate" }>;
    request = { kind, text, from, to };
    size = text;
  } else if (it.kind === "proofread" && isSentences(it.sentences) && oneOf(it.dialect, "us", "uk", "in")) {
    const { kind, sentences, dialect } = it as Extract<AssistantRequest, { kind: "proofread" }>;
    request = { kind, sentences, dialect };
    size = sentences.join(" ");
  } else if (
    it.kind === "explain" && isText(it.question) && it.question.length <= 500 && isText(it.passage) && (isFilled(it.question) || isFilled(it.passage)) &&
    oneOf(it.level, "child", "beginner", "student") && oneOf(it.style, "simple", "steps", "example", "terms") &&
    Array.isArray(it.history) && it.history.length <= 2 && it.history.every((turn) => typeof turn === "object" && turn !== null && isText(turn.question) && isText(turn.answer))
  ) {
    const { kind, question, passage, level, style, history } = it as Extract<AssistantRequest, { kind: "explain" }>;
    request = { kind, question, passage, level, style, history: history.map((turn) => ({ question: turn.question, answer: turn.answer })) };
    size = [question, passage, ...history.flatMap((turn) => [turn.question, turn.answer])].join(" ");
  } else {
    const study = parseStudy(it);
    if (!study) return "invalid";
    request = study;
    size = sizeOf(study);
  }
  return estimateTokens(size) > REQUEST_TOKENS[request.kind] ? "too long" : request;
}
