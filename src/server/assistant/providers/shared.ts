import type { AssistantEvent } from "@/features/assistant/protocol";
import type { Prompt } from "../prompts";

/** What every AI provider has to offer. To add one, write a file like cloudflare.ts and choose it in ../provider.ts. */
export interface Provider {
  isConfigured(): boolean;
  /** Yields pieces of text, then one `end` or `error`. `signal` stops the work, also at the provider. */
  generate(prompt: Prompt, signal: AbortSignal): AsyncGenerator<AssistantEvent>;
}

export interface FileProvider {
  isConfigured(): boolean;
  /** The text on a picture of a page, a JPEG. */
  image(jpeg: Buffer, signal: AbortSignal): AsyncGenerator<AssistantEvent>;
  /** What is said in at most a minute of sound, a WAV file. */
  audio(wav: Buffer, signal: AbortSignal): AsyncGenerator<AssistantEvent>;
}

export const DOWN = "The AI service is not available right now. Please try again in a few minutes.";
export const BUSY = "The AI service is busy.";
export const TOO_LONG = "This text is too long for the AI service. Try a shorter one.";

/** Only the kind of problem is logged. Never a key, what the visitor wrote, or what the provider said about it. */
export const log = (problem: string) => console.error(`assistant: ${problem}`);

/** Shorter than the time the host gives the route. */
const TIMEOUT = 110_000;

/** Turns failures of the connection into a message. The visitor leaving is not a failure. */
export async function* guarded(signal: AbortSignal, work: (stop: AbortSignal) => AsyncGenerator<AssistantEvent>, timeout = TIMEOUT): AsyncGenerator<AssistantEvent> {
  const stop = AbortSignal.any([signal, AbortSignal.timeout(timeout)]);
  try {
    yield* work(stop);
  } catch (error) {
    if (signal.aborted) return;
    log(stop.aborted ? "provider timed out" : `provider not reached (${error instanceof Error ? error.name : "unknown"})`);
    yield { error: DOWN };
  }
}

/** The JSON objects in a stream of server-sent events. */
export async function* readEvents<T>(body: ReadableStream<Uint8Array>): AsyncGenerator<T> {
  let rest = "";
  for await (const chunk of body.pipeThrough(new TextDecoderStream() as unknown as TransformStream<Uint8Array, string>) as unknown as AsyncIterable<string>) {
    const lines = (rest + chunk).split("\n");
    rest = lines.pop() ?? "";
    for (const line of lines) {
      const data = line.startsWith("data:") ? line.slice(5).trim() : "";
      if (data && data !== "[DONE]") yield JSON.parse(data) as T;
    }
  }
}
