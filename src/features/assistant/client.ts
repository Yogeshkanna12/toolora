import { ToolError, throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { UPLOAD, type UploadKind } from "@/features/study/protocol";
import type { AssistantEvent, AssistantRequest } from "./protocol";

const OFFLINE = "The AI service could not be reached. Check your internet connection and try again.";
/** Waiting longer than this is worse than being told to come back. */
const PATIENCE = 65;

class Busy extends ToolError {
  constructor(message: string, readonly seconds: number) {
    super(message);
  }
}

/** The AI answered, but not in a form that can be used. */
export class Unusable extends ToolError {}

const pause = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => { clearTimeout(timer); resolve(); }, { once: true });
  });

const fail = ({ error, retryAfter, unusable }: { error: string; retryAfter?: number; unusable?: true }) => {
  if (retryAfter) return new Busy(retryAfter > 3600 || /tomorrow/.test(error) ? error : `${error} Try again in ${retryAfter > 90 ? `${Math.ceil(retryAfter / 60)} minutes` : `${retryAfter} seconds`}.`, retryAfter);
  return unusable ? new Unusable(error) : new ToolError(error);
};

async function once(url: string, message: { type: string; body: BodyInit }, { signal }: TaskContext, onText?: (text: string) => void): Promise<{ text: string; cut: boolean }> {
  let text = "";
  let response: Response;
  try {
    response = await fetch(url, { method: "POST", headers: { "Content-Type": message.type }, body: message.body, signal, cache: "no-store" });
  } catch {
    throwIfAborted(signal);
    throw new ToolError(OFFLINE);
  }
  if (!response.ok || !response.body) {
    const problem = (await response.json().catch(() => null)) as { error?: string; retryAfter?: number } | null;
    throwIfAborted(signal);
    throw fail({ error: problem?.error ?? "The AI service is not available right now. Please try again in a few minutes.", retryAfter: problem?.retryAfter });
  }
  const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
  let rest = "";
  for (;;) {
    const { done, value } = await reader.read().catch(() => ({ done: true, value: undefined }) as const);
    throwIfAborted(signal);
    if (done) throw new ToolError("The connection was lost before the answer was complete. Please try again.");
    const lines = (rest + value).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      if (!line) continue;
      const event = JSON.parse(line) as AssistantEvent;
      if ("error" in event) throw fail(event);
      if ("end" in event) return { text, cut: event.end === "cut" };
      text += event.text;
      onText?.(text);
    }
  }
}

/** Waits and tries again by itself when the service asks for a short pause. */
async function send(url: string, message: { type: string; body: BodyInit }, context: TaskContext, onText?: (text: string) => void): Promise<{ text: string; cut: boolean }> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await once(url, message, context, onText);
    } catch (error) {
      if (!(error instanceof Busy) || error.seconds > PATIENCE || attempt === 3) throw error;
      context.report(`The AI service is busy. Continuing in ${error.seconds} seconds`);
      await pause(error.seconds * 1000, context.signal);
      throwIfAborted(context.signal);
    }
  }
}

/** Sends one task. */
export async function ask(request: AssistantRequest, context: TaskContext, onText?: (text: string) => void): Promise<{ text: string; cut: boolean }> {
  const answer = await send("/api/assistant", { type: "application/json", body: JSON.stringify(request) }, context, onText);
  if (!answer.text.trim()) throw new ToolError("The AI service sent an empty answer. Please try again.");
  return answer;
}

/** Sends one page or one minute of sound, and gives back the text in it. That can be nothing. */
export const askFile = (kind: UploadKind, body: Blob, context: TaskContext) => send("/api/assistant/file", { type: UPLOAD[kind].type, body }, context);

/** For answers that code reads. */
export async function askJson<T>(request: AssistantRequest, context: TaskContext): Promise<T> {
  const { text } = await ask(request, context);
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ToolError("The AI service sent an unusable answer. Please try again.");
  }
}
