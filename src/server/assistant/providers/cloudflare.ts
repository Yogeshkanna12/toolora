import { BUSY, DOWN, guarded, log, readEvents, TOO_LONG, type Provider } from "./shared";

/**
 * Cloudflare Workers AI: https://developers.cloudflare.com/workers-ai/
 *
 * On the free plan Cloudflare refuses requests once the day's free amount is
 * used up, so nothing is charged unless the account has a paid plan. There is no
 * fallback to another model. This model can be used on the free plan.
 */
const settings = () => ({
  account: process.env.CLOUDFLARE_ACCOUNT_ID,
  token: process.env.CLOUDFLARE_API_TOKEN,
  model: process.env.CLOUDFLARE_AI_MODEL || "@cf/openai/gpt-oss-120b",
  url: (process.env.CLOUDFLARE_AI_URL || "https://api.cloudflare.com/client/v4").replace(/\/$/, ""),
});

const DAY_USED = "The free AI allowance of this site is used up for today. Please try again tomorrow.";
const UNUSABLE = "The AI service sent an unusable answer. Please try again.";

/** Cloudflare's own codes: https://developers.cloudflare.com/workers-ai/platform/errors/ */
const ALLOWANCE_USED = 3036;

interface Failure {
  errors?: { code?: number | string }[];
  error?: { code?: number | string } | string;
}

interface Reply extends Failure {
  choices?: { delta?: { content?: string | null }; finish_reason?: string | null }[];
}

const codeOf = ({ errors, error }: Failure) => Number((Array.isArray(errors) ? errors[0]?.code : undefined) ?? (typeof error === "object" ? error?.code : undefined)) || 0;

/** The free amount starts again at midnight UTC. */
export const secondsToReset = (now = Date.now()) => 86_400 - (Math.floor(now / 1000) % 86_400);

function explain(status: number, failure: Failure) {
  const code = codeOf(failure);
  // Numbers only. The messages are left out, because they can quote the request.
  log(`provider answered ${status}${code ? ` (${code})` : ""}`);
  if (code === ALLOWANCE_USED) return { error: DAY_USED, retryAfter: secondsToReset() };
  if (status === 429 || status === 408 || status === 503) return { error: BUSY, retryAfter: 10 };
  return { error: status === 413 ? TOO_LONG : DOWN };
}

/** The JSON object in an answer, which may have words or a code fence around it. */
export function findJson(text: string, key: string): string | null {
  try {
    const value = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1)) as Record<string, unknown>;
    return Array.isArray(value[key]) ? JSON.stringify({ [key]: value[key] }) : null;
  } catch {
    return null;
  }
}

export const cloudflare: Provider = {
  isConfigured: () => Boolean(settings().account && settings().token),
  generate: (prompt, signal) => guarded(signal, async function* (stop) {
    const { account, token, model, url } = settings();
    const response = await fetch(`${url}/accounts/${encodeURIComponent(account ?? "")}/ai/v1/chat/completions`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      signal: stop,
      cache: "no-store",
      body: JSON.stringify({
        model,
        messages: [{ role: "system", content: prompt.system }, ...prompt.messages],
        stream: true,
        max_tokens: prompt.maxTokens,
        reasoning_effort: "low",
      }),
    });
    if (!response.ok || !response.body) {
      yield explain(response.status, ((await response.json().catch(() => null)) ?? {}) as Failure);
      return;
    }
    let reason: string | null = null;
    let answer = "";
    for await (const reply of readEvents<Reply>(response.body)) {
      if (reply.error || reply.errors?.length) {
        yield explain(response.status, reply);
        return;
      }
      const choice = reply.choices?.[0];
      // Only `content` is the answer. The thinking arrives in other fields and is left out.
      if (choice?.delta?.content) {
        if (prompt.list) answer += choice.delta.content;
        else yield { text: choice.delta.content };
      }
      reason = choice?.finish_reason ?? reason;
    }
    if (!reason) {
      log("provider broke off");
      yield { error: DOWN };
      return;
    }
    if (prompt.list) {
      // Cloudflare does not guarantee JSON for this model, so it is checked here.
      const json = findJson(answer, prompt.list);
      if (!json) {
        log("provider sent no usable list");
        yield { error: UNUSABLE };
        return;
      }
      yield { text: json };
    }
    yield { end: reason === "length" ? "cut" : "complete" };
  }),
};
