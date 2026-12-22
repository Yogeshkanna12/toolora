"use client";

import { useId } from "react";

interface Props {
  label: string;
  unit: string;
  /** Kept as text so that a half-typed number is never rewritten. */
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max: number;
  placeholder?: string;
  disabled?: boolean;
}

/** Null when the box is empty, undefined when the text is not an allowed whole number. */
export function parseWhole(value: string, min: number, max: number): number | null | undefined {
  const text = value.trim();
  if (!text) return null;
  const number = Number(text);
  return /^\d+$/.test(text) && number >= min && number <= max ? number : undefined;
}

export function NumberInput({ label, unit, value, onChange, min = 1, max, placeholder, disabled }: Props) {
  const id = useId();
  const invalid = parseWhole(value, min, max) === undefined;
  return (
    <div className="min-w-0 flex-1">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <div className="relative mt-2">
        <input
          id={id}
          type="text"
          inputMode="numeric"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          aria-invalid={invalid}
          aria-describedby={invalid ? `${id}-error` : undefined}
          onChange={(event) => onChange(event.target.value)}
          className="h-11 w-full rounded-control border border-line-strong bg-background pr-10 pl-3 tabular-nums aria-invalid:border-danger disabled:opacity-50"
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-3 grid place-items-center text-sm text-muted">{unit}</span>
      </div>
      {invalid && <p id={`${id}-error`} role="alert" className="mt-1.5 text-sm text-danger">Enter a whole number from {min} to {max.toLocaleString("en")}.</p>}
    </div>
  );
}
