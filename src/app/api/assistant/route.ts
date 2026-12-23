import type { AssistantEvent } from "@/features/assistant/protocol";
import { waitFor } from "@/server/assistant/limit";
import { promptFor } from "@/server/assistant/prompts";
import { provider } from "@/server/assistant/provider";
import { isOpenIn } from "@/server/assistant/region";
import { parseRequest } from "@/server/assistant/validate";

export const maxDuration = 60;

const MAX_BYTES = 250_000;
const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

const refuse = (status: number, error: string, retryAfter?: number) =>
  Response.json({ error, retryAfter } satisfies AssistantEvent, { status, headers: { ...HEADERS, ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}) } });

/** Other websites may not spend this site's allowance through their visitors' browsers. */
function isOwnPage(request: Request): boolean {
  const origin = request.headers.get("origin");
  try {
    return origin !== null && new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** Reads at most MAX_BYTES, whatever the sender says about the length. */
async function readBody(request: Request): Promise<string | null> {
  if (!request.body || Number(request.headers.get("content-length")) > MAX_BYTES) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > MAX_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString("utf8");
}

/** Passes one task on to the AI provider. Nothing is stored, and no text is written to the logs. */
export async function POST(request: Request) {
  if (!isOwnPage(request) || !request.headers.get("content-type")?.startsWith("application/json")) return refuse(403, "This request did not come from the tool's own page.");
  const body = await readBody(request);
  if (body === null) return refuse(413, "This text is too long.");
  let parsed;
  try {
    parsed = parseRequest(JSON.parse(body));
  } catch {
    parsed = "invalid" as const;
  }
  if (parsed === "invalid") return refuse(400, "The request could not be read. Reload the page and try again.");
  if (parsed === "too long") return refuse(413, "This text is too long.");
  if (!provider.isConfigured()) return refuse(503, "The AI service has not been set up on this site yet.");
  // Vercel sets this header itself, so a visitor cannot choose it.
  if (!isOpenIn(request.headers.get("x-vercel-ip-country"))) return refuse(451, "The AI text tools are not available in your country yet, because of the terms of our AI provider. All other tools work, and so does the quick proofreading check.");
  // Set by the host. Without one, everybody shares one allowance.
  const wait = waitFor(request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local");
  if (wait) return refuse(429, wait > 3600 ? "You have reached today's limit for the AI text tools. Please come back tomorrow." : "That was a lot of requests in a short time.", wait);

  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort());
  const events = provider.generate(promptFor(parsed), stop.signal);
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      async pull(controller) {
        const { done, value } = await events.next();
        if (done) controller.close();
        else controller.enqueue(encoder.encode(`${JSON.stringify(value)}\n`));
      },
      cancel: () => stop.abort(),
    }),
    // no-transform keeps proxies from collecting the answer before passing it on.
    { headers: { ...HEADERS, "Cache-Control": "no-store, no-transform", "Content-Type": "application/x-ndjson; charset=utf-8" } },
  );
}
