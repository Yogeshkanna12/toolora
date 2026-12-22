import type { Linter } from "harper.js";
import { ToolError } from "@/lib/errors";

export type Dialect = "us" | "uk" | "in";

export interface Finding {
  start: number;
  end: number;
  kind: string;
  message: string;
  /** Replacements for the marked text, best first. */
  options: string[];
}

let linter: Promise<Linter> | null = null;
let current: Dialect | null = null;

/** Harper: hand-written rules and a dictionary for English. Runs in its own worker. */
export async function proofread(text: string, dialect: Dialect): Promise<Finding[]> {
  const { createBinaryModuleFromUrl, Dialect: Kinds, SuggestionKind, WorkerLinter } = await import("harper.js");
  try {
    linter ??= (async () => {
      // Fetched here, because the library waits forever when its own download fails.
      const load = async (options?: RequestInit) => {
        const response = await fetch("/harper/harper.wasm", options);
        if (!response.ok) throw new Error("download");
        return response.arrayBuffer();
      };
      // A full disk can make the browser drop a download that it tries to keep.
      const program = await load().catch(() => load({ cache: "no-store" }));
      const address = URL.createObjectURL(new Blob([program], { type: "application/wasm" }));
      const made = new WorkerLinter({ binary: createBinaryModuleFromUrl(address, "slim") });
      await made.setup();
      return made;
    })();
    const ready = await linter;
    if (current !== dialect) {
      await ready.setDialect({ us: Kinds.American, uk: Kinds.British, in: Kinds.Indian }[dialect]);
      current = dialect;
    }
    const lints = await ready.lint(text, { language: "plaintext" });
    // Harper counts characters, JavaScript counts UTF-16 units.
    const units = [0];
    for (const character of text) units.push(units[units.length - 1] + character.length);
    return lints
      .map((lint) => {
        const span = lint.span();
        const [start, end] = [units[span.start], units[span.end]];
        const marked = text.slice(start, end);
        const options = lint.suggestions().map((suggestion) => {
          const replacement = suggestion.get_replacement_text();
          return suggestion.kind() === SuggestionKind.Remove ? "" : suggestion.kind() === SuggestionKind.InsertAfter ? marked + replacement : replacement;
        });
        return { start, end, kind: lint.lint_kind(), message: lint.message(), options };
      })
      .sort((a, b) => a.start - b.start);
  } catch {
    linter = null;
    current = null;
    throw new ToolError("The proofreader could not be loaded. Check your connection and try again.");
  }
}
