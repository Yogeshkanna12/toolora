"use client";

import { Play } from "lucide-react";
import { useState } from "react";
import { clock, parseClock } from "../time";

export const panel = "rounded-card border border-line bg-surface p-5 md:p-6";

/** Plays the video from a moment. */
export function TimeButton({ from, to, play }: { from: number; to?: number; play: (from: number, to?: number) => void }) {
  return (
    <button
      type="button"
      onClick={() => play(from, to)}
      aria-label={`Play from ${clock(from)}`}
      className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-control bg-primary/20 px-2.5 font-button text-sm text-accent tabular-nums transition-colors hover:bg-primary/40 hover:text-white"
    >
      <Play aria-hidden className="size-3 fill-current" /> {clock(from)}
    </button>
  );
}

const show = (seconds: number) => {
  const tenths = Math.round(seconds * 10) / 10;
  const whole = clock(tenths);
  return `${whole}.${Math.round((tenths % 1) * 10) % 10}`;
};

/** A time that can be typed. What cannot be read as a time is put back. */
export function TimeInput({ label, value, min, max, disabled, onChange }: { label: string; value: number; min: number; max: number; disabled?: boolean; onChange: (value: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    const next = draft === null ? null : parseClock(draft);
    setDraft(null);
    if (next !== null && Math.abs(next - value) > 0.04) onChange(Math.min(max, Math.max(min, next)));
  };
  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label={label}
      value={draft ?? show(value)}
      disabled={disabled}
      onChange={(event) => setDraft(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => event.key === "Enter" && commit()}
      className="h-9 w-[5.5rem] rounded-control border border-line-strong bg-background px-2 text-center text-sm tabular-nums disabled:opacity-50"
    />
  );
}

/** Shown while nobody has pressed the button yet. */
export function Hint({ children }: { children: string }) {
  return <p className="text-sm leading-relaxed text-muted">{children}</p>;
}
