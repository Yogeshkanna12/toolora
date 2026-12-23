import type { AssistantEvent } from "@/features/assistant/protocol";

/** What the two AI routes have in common. */

const HEADERS = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export const refuse = (status: number, error: string, retryAfter?: number) =>
  Response.json({ error, retryAfter } satisfies AssistantEvent, { status, headers: { ...HEADERS, ...(retryAfter ? { "Retry-After": String(retryAfter) } : {}) } });

/** Other websites may not spend this site's allowance through their visitors' browsers. */
export function isOwnPage(request: Request): boolean {
  const origin = request.headers.get("origin");
  try {
    return origin !== null && new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

/** Reads at most `limit` bytes, whatever the sender says about the length. */
export async function readBody(request: Request, limit: number): Promise<Buffer | null> {
  if (!request.body || Number(request.headers.get("content-length")) > limit) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  for await (const chunk of request.body as unknown as AsyncIterable<Uint8Array>) {
    size += chunk.byteLength;
    if (size > limit) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** Set by the host. Without one, everybody shares one allowance. */
export const visitorOf = (request: Request) => request.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";

export const tooMany = (wait: number) => refuse(429, wait > 3600 ? "You have reached today's limit for the AI tools. Please come back tomorrow." : "That was a lot of requests in a short time.", wait);

/** Passes the answer on piece by piece, and stops the provider when the visitor leaves. */
export function streamEvents(request: Request, start: (signal: AbortSignal) => AsyncGenerator<AssistantEvent>): Response {
  const stop = new AbortController();
  request.signal.addEventListener("abort", () => stop.abort());
  const events = start(stop.signal);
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
