import { BUSY, DOWN, guarded, log, readEvents, TOO_LONG, type Provider } from "./shared";

/**
 * NOT IN USE. The former provider, kept until Gemini has been confirmed with a real key.
 * The site tells visitors that their text goes to Google, so do not switch back without changing that.
 */
const settings = () => ({ key: process.env.GROQ_API_KEY, model: process.env.GROQ_MODEL || "openai/gpt-oss-120b" });

interface Reply {
  error?: unknown;
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
}

export const groq: Provider = {
  isConfigured: () => Boolean(settings().key),
  generate: (prompt, signal) => guarded(signal, async function* (stop) {
    const { key, model } = settings();
    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      signal: stop,
      cache: "no-store",
      body: JSON.stringify({
        model, messages: [{ role: "system", content: prompt.system }, ...prompt.messages], stream: true, max_completion_tokens: prompt.maxTokens,
        ...(model.includes("gpt-oss") ? { reasoning_effort: "low", include_reasoning: false } : {}),
        ...(prompt.schema ? { response_format: { type: "json_schema", json_schema: { name: "answer", strict: true, schema: prompt.schema } } } : {}),
      }),
    });
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      log(`provider answered ${response.status}`);
      if (response.status === 429) yield { error: BUSY, retryAfter: Math.ceil(Number(response.headers.get("retry-after"))) || 20 };
      else yield { error: response.status === 413 ? TOO_LONG : DOWN };
      return;
    }
    let reason: string | null = null;
    for await (const { error, choices } of readEvents<Reply>(response.body)) {
      if (error) break;
      if (choices?.[0]?.delta?.content) yield { text: choices[0].delta.content };
      reason = choices?.[0]?.finish_reason ?? reason;
    }
    if (reason) yield { end: reason === "length" ? "cut" : "complete" };
    else yield { error: DOWN };
  }),
};
