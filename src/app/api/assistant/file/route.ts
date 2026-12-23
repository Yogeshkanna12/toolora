import { UPLOAD, type UploadKind } from "@/features/study/protocol";
import { checkUpload, fileCost } from "@/server/assistant/files";
import { isOwnPage, readBody, refuse, streamEvents, tooMany, visitorOf } from "@/server/assistant/http";
import { waitFor } from "@/server/assistant/limit";
import { fileProvider } from "@/server/assistant/provider";

export const maxDuration = 120;

/**
 * Passes one picture of a page, or one minute of sound, on to the AI provider.
 * It is held in memory for that long and never written to disk or to the logs.
 */
export async function POST(request: Request) {
  const type = request.headers.get("content-type");
  const kind = (Object.keys(UPLOAD) as UploadKind[]).find((key) => UPLOAD[key].type === type);
  if (!isOwnPage(request)) return refuse(403, "This request did not come from the tool's own page.");
  if (!kind) return refuse(415, "This type of file is not supported.");
  const bytes = await readBody(request, UPLOAD[kind].bytes);
  if (bytes === null) return refuse(413, "This file is too large.");
  if (!checkUpload(kind, bytes)) return refuse(400, "This file is damaged or not of the type it claims to be.");
  if (!fileProvider.isConfigured()) return refuse(503, "The AI service has not been set up on this site yet.");
  const wait = waitFor(visitorOf(request), fileCost(kind, bytes), Date.now(), kind);
  return wait ? tooMany(wait) : streamEvents(request, (signal) => fileProvider[kind](bytes, signal));
}
