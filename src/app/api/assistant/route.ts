import { isOwnPage, readBody, refuse, streamEvents, tooMany, visitorOf } from "@/server/assistant/http";
import { waitFor } from "@/server/assistant/limit";
import { costOf, promptFor } from "@/server/assistant/prompts";
import { provider } from "@/server/assistant/provider";
import { parseRequest } from "@/server/assistant/validate";

export const maxDuration = 120;

const MAX_BYTES = 100_000;

/** Passes one task on to the AI provider. Nothing is stored, and no text is written to the logs. */
export async function POST(request: Request) {
  if (!isOwnPage(request) || !request.headers.get("content-type")?.startsWith("application/json")) return refuse(403, "This request did not come from the tool's own page.");
  const body = await readBody(request, MAX_BYTES);
  if (body === null) return refuse(413, "This text is too long.");
  let parsed;
  try {
    parsed = parseRequest(JSON.parse(body.toString("utf8")));
  } catch {
    parsed = "invalid" as const;
  }
  if (parsed === "invalid") return refuse(400, "The request could not be read. Reload the page and try again.");
  if (parsed === "too long") return refuse(413, "This text is too long.");
  if (!provider.isConfigured()) return refuse(503, "The AI service has not been set up on this site yet.");
  const prompt = promptFor(parsed);
  const wait = waitFor(visitorOf(request), costOf(prompt));
  return wait ? tooMany(wait) : streamEvents(request, (signal) => provider.generate(prompt, signal));
}
