import { checkFeedback } from "@/features/feedback/feedback";
import { isOwnPage, readBody, visitorOf } from "@/server/assistant/http";
import { deliver } from "@/server/feedback/email";
import { waitForFeedback } from "@/server/feedback/limit";

const MAX_BYTES = 20_000;
const FAILED = "Your feedback could not be submitted right now. Please try again later.";

const reply = (status: number, body: object, headers: Record<string, string> = {}) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", ...headers } });

/** Emails one piece of feedback to the owner. Nothing is stored here, and no part of it is written to the logs. */
export async function POST(request: Request) {
  if (!isOwnPage(request) || !request.headers.get("content-type")?.startsWith("application/json")) return reply(403, { error: FAILED });
  const body = await readBody(request, MAX_BYTES);
  if (body === null) return reply(413, { error: "Your feedback is too long." });
  let input: Record<string, unknown>;
  try {
    input = JSON.parse(body.toString("utf8"));
    if (typeof input !== "object" || input === null) throw new TypeError();
  } catch {
    return reply(400, { error: FAILED });
  }
  // People cannot see this field, so only a program fills it in.
  if (input.website) return reply(400, { error: FAILED });
  // Only the known fields are taken over. A recipient in the request has no effect.
  const { feedback, errors } = checkFeedback(input);
  if (Object.keys(errors).length) return reply(400, { error: "Please check the marked fields.", errors });
  const wait = waitForFeedback(visitorOf(request));
  if (wait) return reply(429, { error: "You have sent several messages in a short time. Please try again later." }, { "Retry-After": String(wait) });
  return (await deliver(feedback)) ? reply(200, { ok: true }) : reply(502, { error: FAILED });
}
