import { MESSAGES, ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import type { AiMethods, AiRequest, AiResponse } from "./protocol";

interface Pending {
  resolve: (value: never) => void;
  reject: (error: unknown) => void;
  report: (label: string, value?: number) => void;
}

const FAILURES = {
  download: "The AI model could not be downloaded. Check your connection and try again.",
  memory: "Your device ran out of memory for this AI model. Close other tabs, or try a smaller file.",
  failed: "The AI model could not process this file.",
} as const;

/**
 * Runs AI models in a background worker on this device, so the page stays
 * responsive and nothing is sent anywhere. Cancelling ends the worker, which
 * also gives its memory back at once.
 */
export class AiEngine {
  #worker: Worker | null = null;
  #pending = new Map<number, Pending>();
  #next = 0;

  #start(): Worker {
    if (typeof Worker === "undefined" || typeof WebAssembly === "undefined") throw new ToolError("This browser is too old to run AI models. Update it and try again.");
    const worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<AiResponse>) => {
      const pending = this.#pending.get(data.id);
      if (!pending) return;
      if ("progress" in data) return pending.report(data.progress.label, data.progress.value);
      this.#pending.delete(data.id);
      if ("error" in data) pending.reject(new ToolError(FAILURES[data.error]));
      else pending.resolve(data.output as never);
    };
    worker.onerror = () => this.#stop(new ToolError(MESSAGES.memory));
    return worker;
  }

  #stop(reason: unknown) {
    this.#worker?.terminate();
    this.#worker = null;
    const waiting = [...this.#pending.values()];
    this.#pending.clear();
    for (const { reject } of waiting) reject(reason);
  }

  call<K extends keyof AiMethods>(method: K, input: AiMethods[K]["input"], { signal, report }: TaskContext, transfer: Transferable[] = []): Promise<AiMethods[K]["output"]> {
    return new Promise((resolve, reject) => {
      const abort = () => this.#stop(new DOMException("Cancelled", "AbortError"));
      if (signal.aborted) return reject(new DOMException("Cancelled", "AbortError"));
      signal.addEventListener("abort", abort, { once: true });
      const settle = <T>(next: (value: T) => void) => (value: T) => {
        signal.removeEventListener("abort", abort);
        next(value);
      };
      const id = this.#next++;
      try {
        this.#worker ??= this.#start();
        this.#pending.set(id, { resolve: settle(resolve), reject: settle(reject), report });
        this.#worker.postMessage({ id, method, input } satisfies AiRequest, transfer);
      } catch (error) {
        this.#pending.delete(id);
        settle(reject)(error);
      }
    });
  }

  /** Frees the memory held by loaded models. The engine starts again when it is next used. */
  release() {
    this.#stop(new DOMException("Cancelled", "AbortError"));
  }
}
