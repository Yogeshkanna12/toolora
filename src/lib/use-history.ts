"use client";

import { useCallback, useState } from "react";

interface History<T> {
  past: T[];
  now: T;
  future: T[];
  /** What was changed last, and when. Dragging a slider counts as one change. */
  last: { key: string; time: number };
}

const LIMIT = 50;

/** Settings that can be undone and redone. */
export function useHistory<T extends object>(start: T) {
  const [history, setHistory] = useState<History<T>>({ past: [], now: start, future: [], last: { key: "", time: 0 } });

  const change = useCallback(<K extends keyof T & string>(key: K, value: T[K]) => {
    const time = Date.now();
    setHistory(({ past, now, last }) => {
      const same = last.key === key && time - last.time < 800;
      return { past: same ? past : [...past, now].slice(-LIMIT), now: { ...now, [key]: value }, future: [], last: { key, time } };
    });
  }, []);

  const undo = useCallback(() => setHistory((state) => {
    const previous = state.past.at(-1);
    return previous ? { past: state.past.slice(0, -1), now: previous, future: [state.now, ...state.future], last: { key: "", time: 0 } } : state;
  }), []);

  const redo = useCallback(() => setHistory((state) => {
    const [next, ...future] = state.future;
    return next ? { past: [...state.past, state.now], now: next, future, last: { key: "", time: 0 } } : state;
  }), []);

  /** Goes to other settings, which can itself be undone. */
  const replace = useCallback((next: T) => setHistory(({ past, now }) => ({ past: [...past, now].slice(-LIMIT), now: next, future: [], last: { key: "", time: 0 } })), []);

  /** Begins again without a past. */
  const restart = useCallback((next: T) => setHistory({ past: [], now: next, future: [], last: { key: "", time: 0 } }), []);

  return { now: history.now, change, undo, redo, replace, restart, canUndo: history.past.length > 0, canRedo: history.future.length > 0 };
}
