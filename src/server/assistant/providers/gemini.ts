import { BUSY, DOWN, guarded, log, readEvents, TOO_LONG, type Provider } from "./shared";

/**
 * Google's Gemini API: https://aistudio.google.com/docs
 *
 * The model is stable and free of charge on the free tier. There is no fallback
 * to another model, so nothing can move to a paid one by itself. Whether use is
 * free depends on the Google project: it is, as long as no billing is linked to it.
 */
const settings = () => ({
  key: process.env.GEMINI_API_KEY,
  model: process.env.GEMINI_MODEL || "gemini-3.5-flash-lite",
  url: (process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com/v1beta").replace(/\/$/, ""),
});

const DAY_USED = "The free AI allowance of this site is used up for today. Please try again tomorrow.";
const DECLINED = "The AI service did not want to answer this. Its safety rules may have been triggered. Try other words or another text.";

/** Off by default for this model. Only clear cases, so that ordinary texts about hard subjects still work. */
const SAFETY = ["HARASSMENT", "HATE_SPEECH", "SEXUALLY_EXPLICIT", "DANGEROUS_CONTENT"].map((kind) => ({ category: `HARM_CATEGORY_${kind}`, threshold: "BLOCK_ONLY_HIGH" }));

interface Reply {
  error?: unknown;
  promptFeedback?: { blockReason?: string };
  candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
}

interface Failure {
  error?: { status?: string; details?: { "@type"?: string; reason?: string; retryDelay?: string; violations?: { quotaId?: string }[] }[] };
}

const constant = (value: unknown) => (typeof value === "string" && /^[A-Z_]{1,60}$/.test(value) ? ` ${value}` : "");

/** Daily allowances start again at midnight in California. */
export function secondsToReset(now = new Date()): number {
  const [hour, minute, second] = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Los_Angeles", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).format(now).split(":").map(Number);
  return 86_400 - (hour * 3600 + minute * 60 + second);
}

async function* explainFailure(response: Response) {
  const { error } = ((await response.json().catch(() => null)) ?? {}) as Failure;
  const details = Array.isArray(error?.details) ? error.details : [];
  // Google's own constants, such as API_KEY_INVALID. Its messages are left out, because they can quote the request.
  log(`provider answered ${response.status}${constant(error?.status)}${details.map(({ reason }) => constant(reason)).join("")}`);
  if (response.status === 429) {
    if (details.some(({ violations }) => violations?.some(({ quotaId }) => /PerDay/i.test(quotaId ?? "")))) yield { error: DAY_USED, retryAfter: secondsToReset() };
    else {
      const wait = Math.ceil(parseFloat(details.find(({ retryDelay }) => retryDelay)?.retryDelay ?? ""));
      yield { error: BUSY, retryAfter: wait > 0 ? wait : 20 };
    }
  } else if (response.status === 503) yield { error: BUSY, retryAfter: 5 };
  else yield { error: response.status === 413 ? TOO_LONG : DOWN };
}

export const gemini: Provider = {
  isConfigured: () => Boolean(settings().key),
  generate: (prompt, signal) => guarded(signal, async function* (stop) {
    const { key, model, url } = settings();
    const response = await fetch(`${url}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: "POST",
      // In a header, because addresses end up in logs.
      headers: { "Content-Type": "application/json", "x-goog-api-key": key ?? "" },
      signal: stop,
      cache: "no-store",
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: prompt.system }] },
        contents: prompt.messages.map(({ role, content }) => ({ role: role === "assistant" ? "model" : "user", parts: [{ text: content }] })),
        // Google keeps no copy for the project's owner to read.
        store: false,
        safetySettings: SAFETY,
        generationConfig: {
          maxOutputTokens: prompt.maxTokens,
          thinkingConfig: { thinkingLevel: prompt.careful ? "LOW" : "MINIMAL" },
          ...(prompt.schema ? { responseFormat: { text: { mimeType: "APPLICATION_JSON", schema: prompt.schema } } } : {}),
        },
      }),
    });
    if (!response.ok || !response.body) {
      yield* explainFailure(response);
      return;
    }
    let reason: string | undefined;
    for await (const reply of readEvents<Reply>(response.body)) {
      if (reply.error) {
        log("provider failed while answering");
        yield { error: DOWN };
        return;
      }
      if (reply.promptFeedback?.blockReason) reason = reply.promptFeedback.blockReason;
      const candidate = reply.candidates?.[0];
      for (const part of candidate?.content?.parts ?? []) if (part.text && !part.thought) yield { text: part.text };
      reason = candidate?.finishReason ?? reason;
    }
    if (reason === "STOP") yield { end: "complete" };
    else if (reason === "MAX_TOKENS") yield { end: "cut" };
    else {
      log(reason ? `provider stopped:${constant(reason)}` : "provider broke off");
      yield { error: reason ? DECLINED : DOWN };
    }
  }),
};
