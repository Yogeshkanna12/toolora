import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { getTranslationFiles } from "./files";
import type { Language } from "./languages";

/** The directions needed between two languages. Everything goes through English. */
export const routeOf = (from: Language, to: Language): string[] =>
  from === to ? [] : from === "en" || to === "en" ? [from + to] : [`${from}en`, `en${to}`];

/** Runs Mozilla's translation models in a background worker on this device. */
class Translator {
  #worker: Worker | null = null;
  #waiting = new Map<number, { resolve: (value: never) => void; reject: (error: unknown) => void }>();
  #next = 1;
  #loaded: string[] = [];

  #call<T>(name: string, ...args: unknown[]): Promise<T> {
    return new Promise((resolve, reject) => {
      const id = this.#next++;
      this.#waiting.set(id, { resolve, reject });
      this.#worker?.postMessage({ id, name, args });
    });
  }

  async #start() {
    if (this.#worker) return;
    const worker = new Worker("/bergamot/translator-worker.js");
    this.#worker = worker;
    worker.onmessage = ({ data }: MessageEvent<{ id: number; result?: unknown; error?: unknown }>) => {
      const waiting = this.#waiting.get(data.id);
      this.#waiting.delete(data.id);
      if (data.error) waiting?.reject(new ToolError("The translation model could not process this text."));
      else waiting?.resolve(data.result as never);
    };
    worker.onerror = () => this.stop(new ToolError("The translator stopped. Your device may be low on memory. Close other tabs and try again."));
    await this.#call("initialize", { cacheSize: 0 });
  }

  stop(reason: unknown = new DOMException("Cancelled", "AbortError")) {
    this.#worker?.terminate();
    this.#worker = null;
    this.#loaded = [];
    const waiting = [...this.#waiting.values()];
    this.#waiting.clear();
    for (const { reject } of waiting) reject(reason);
  }

  async #load(name: string, context: TaskContext) {
    if (this.#loaded.includes(name)) return;
    const files = await getTranslationFiles(name, context);
    context.signal.throwIfAborted();
    // Two directions are enough for any pair. More would only take memory.
    while (this.#loaded.length > 1) {
      const old = this.#loaded.shift()!;
      await this.#call("freeTranslationModel", { from: old.slice(0, 2), to: old.slice(2) });
    }
    const vocabs = files.vocab ? [files.vocab] : [files.srcVocab, files.trgVocab];
    await this.#call("loadTranslationModel", { from: name.slice(0, 2), to: name.slice(2) }, {
      model: files.model, shortlist: files.lexicalShortlist, vocabs,
      // Sentences arrive already split. Its own splitter would stop after "Dr.".
      config: { "ssplit-mode": "sentence" },
    });
    this.#loaded.push(name);
  }

  /** Translates each text on its own and gives them back in the same order. */
  async translate(texts: string[], from: Language, to: Language, context: TaskContext, onPart?: (done: string[]) => void): Promise<string[]> {
    const route = routeOf(from, to);
    if (!route.length || !texts.length) return texts;
    const abort = () => this.stop();
    context.signal.throwIfAborted();
    context.signal.addEventListener("abort", abort, { once: true });
    try {
      await this.#start();
      // The one that is already here first, so that it is not removed to make room for the other.
      for (const name of [...route].sort((a, b) => Number(this.#loaded.includes(b)) - Number(this.#loaded.includes(a)))) {
        if (this.#loaded.includes(name)) this.#loaded.push(...this.#loaded.splice(this.#loaded.indexOf(name), 1));
        else await this.#load(name, context);
      }
      const models = route.map((name) => ({ from: name.slice(0, 2), to: name.slice(2) }));
      const total = texts.reduce((sum, text) => sum + text.length, 0) || 1;
      const done: string[] = [];
      let length = 0;
      while (done.length < texts.length) {
        context.report("Translating", length / total);
        const batch: string[] = [];
        let size = 0;
        for (let i = done.length; i < texts.length && (size < 600 || !batch.length); i++) {
          batch.push(texts[i]);
          size += texts[i].length;
        }
        const results = await this.#call<{ target: { text: string } }[]>("translate", { models, texts: batch.map((text) => ({ text, html: false })) });
        done.push(...results.map(({ target }) => target.text));
        length += size;
        onPart?.(done);
      }
      return done;
    } catch (error) {
      if (context.signal.aborted) throw new DOMException("Cancelled", "AbortError");
      throw error;
    } finally {
      context.signal.removeEventListener("abort", abort);
    }
  }
}

export type { Translator };
export const createTranslator = () => new Translator();
