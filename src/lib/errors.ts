/** An error whose message is written for the person using the tool. */
export class ToolError extends Error {
  override name = "ToolError";
}

export const MESSAGES = {
  password: "This PDF is protected with a password or editing restrictions. Save an unprotected copy from your PDF reader, then try again.",
  corrupt: "This PDF is damaged or incomplete, and could not be read. Try opening it in a PDF reader and saving a new copy.",
  memory: "Your browser ran out of memory. Close other tabs, or try fewer pages or a lower quality.",
} as const;

/**
 * Turns any failure into safe, plain text. Unknown errors are never shown or
 * logged in full, because library messages can quote document contents.
 */
export function toUserMessage(error: unknown): string {
  if (error instanceof ToolError) return error.message;
  if (error instanceof RangeError || (error instanceof Error && /memory|allocation/i.test(error.message))) return MESSAGES.memory;
  if (error instanceof Error && /dynamically imported module|Loading chunk|Failed to (load|fetch)/i.test(error.message)) {
    return "Part of this tool could not be downloaded. Check your connection, reload the page and try again.";
  }
  return "Something went wrong while processing this file. It may use a feature this tool does not support.";
}

export function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) throw new DOMException("Cancelled", "AbortError");
}

/** Lets the browser paint and respond between chunks of heavy work. */
export const yieldToBrowser = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
