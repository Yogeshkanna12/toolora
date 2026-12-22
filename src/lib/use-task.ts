"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { toUserMessage } from "./errors";

export interface TaskContext {
  signal: AbortSignal;
  /** `value` is real progress from 0 to 1. Leave it out when it is unknown. */
  report: (label: string, value?: number) => void;
}

export type TaskState<T> =
  | { status: "idle" }
  | { status: "working"; label: string; value?: number }
  | { status: "done"; result: T }
  | { status: "error"; message: string };

/**
 * Runs one cancellable job at a time and exposes its state for rendering.
 * Leaving the page aborts whatever is running.
 */
export function useTask<T>() {
  const [state, setState] = useState<TaskState<T>>({ status: "idle" });
  const controller = useRef<AbortController | null>(null);

  useEffect(() => () => controller.current?.abort(), []);

  const run = useCallback(async (job: (context: TaskContext) => Promise<T>) => {
    controller.current?.abort();
    const current = new AbortController();
    controller.current = current;
    const { signal } = current;
    setState({ status: "working", label: "Starting" });
    try {
      const result = await job({
        signal,
        report: (label, value) => {
          if (!signal.aborted) setState({ status: "working", label, value });
        },
      });
      if (signal.aborted) return undefined;
      setState({ status: "done", result });
      return result;
    } catch (error) {
      // Development only: library errors can quote document contents.
      if (process.env.NODE_ENV === "development" && !signal.aborted) console.error(error);
      if (!signal.aborted) setState({ status: "error", message: toUserMessage(error) });
      return undefined;
    }
  }, []);

  const reset = useCallback(() => {
    controller.current?.abort();
    setState({ status: "idle" });
  }, []);

  return { state, run, reset };
}
