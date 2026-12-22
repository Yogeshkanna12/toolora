import type { AssistantEvent } from "@/features/assistant/protocol";
import type { Prompt } from "./prompts";

/** The only file that knows who the provider is. Any service with an OpenAI-style chat API fits here. */

const settings = () => ({
  key: process.env.GROQ_API_KEY,
  model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
  url: (process.env.GROQ_BASE_URL || "https://api.groq.com/openai/v1").replace(/\/$/, ""),
});

export const isConfigured = () => Boolean(settings().key);

const TIMEOUT = 50_000;
const BUSY = "The AI service is busy.";
const DOWN = "The AI service is not available right now. Please try again in a few minutes.";

/** Only the kind of problem is logged. Never what the visitor wrote or what the provider said about it. */
const log = (problem: string) => console.error(`assistant: ${problem}`);

export async function* generate(prompt: Prompt, signal: AbortSignal): AsyncGenerator<AssistantEvent> {
  const { key, model, url } = settings();
  const stop = AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT)]);
  try {
    const response = await fetch(`${url}/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      signal: stop,
      cache: "no-store",
      body: JSON.stringify({
        model, messages: prompt.messages, stream: true, temperature: prompt.temperature, max_completion_tokens: prompt.maxTokens,
        ...(model.includes("gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {}),
        ...(prompt.schema ? { response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: prompt.schema } } } : {}),
      }),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      log(`provider answered ${response.status}`);
      if (response.status === 429) {
        const wait = Number(response.headers.get("retry-after"));
        yield { error: BUSY, retryAfter: Number.isFinite(wait) && wait > 0 ? Math.ceil(wait) : 20 };
      } else yield { error: response.status === 413 ? "This text is too long for the AI service. Try a shorter one." : DOWN };
      return;
    }
    let rest = "";
    let reason: string | null = null;
    for await (const chunk of response.body.pipeThrough(new TextDecoderStream()) as unknown as AsyncIterable<string>) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop() ?? "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        const data = line.slice(5).trim();
        if (data === "[DONE]" || !data) continue;
        const part = JSON.parse(data) as { error?: unknown; choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[] };
        if (part.error) {
          log("provider failed while answering");
          yield { error: DOWN };
          return;
        }
        const choice = part.choices?.[0];
        if (choice?.delta?.content) yield { text: choice.delta.content };
        reason = choice?.finish_reason ?? reason;
      }
    }
    if (reason) yield { end: reason === "length" ? "cut" : "complete" };
    else {
      log("provider broke off");
      yield { error: DOWN };
    }
  } catch (error) {
    if (signal.aborted) return; // The visitor left or pressed Cancel.
    log(stop.aborted ? "provider timed out" : `provider not reached (${error instanceof Error ? error.name : "unknown"})`);
    yield { error: DOWN };
  }
}
