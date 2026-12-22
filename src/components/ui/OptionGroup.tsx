"use client";

import { useId, type ReactNode } from "react";
import { cn } from "@/lib/cn";

interface Option<T extends string> {
  value: T;
  label: string;
  hint?: ReactNode;
  disabled?: boolean;
}

interface Props<T extends string> {
  legend: string;
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  /** Rows suit options with hints; a grid suits short labels. */
  layout?: "rows" | "grid";
  disabled?: boolean;
  hideLegend?: boolean;
}

/** Native radio buttons with the look of selectable tiles. */
export function OptionGroup<T extends string>({ legend, value, options, onChange, layout = "grid", disabled, hideLegend }: Props<T>) {
  const name = useId();
  return (
    <fieldset disabled={disabled} className="min-w-0 disabled:opacity-50">
      <legend className={cn("mb-2.5 text-sm font-medium", hideLegend && "sr-only")}>{legend}</legend>
      <div
        className={cn("grid gap-2", layout === "rows" && "grid-cols-1")}
        style={layout === "grid" ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
      >
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "relative flex min-h-11 cursor-pointer flex-col justify-center rounded-control border border-line px-3 py-2 transition-colors",
              "hover:border-line-strong has-checked:border-primary has-checked:bg-primary/20",
              "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent",
              "has-disabled:cursor-not-allowed has-disabled:opacity-60",
              layout === "grid" && "items-center text-center",
              layout === "rows" && "px-4 py-3",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={value === option.value}
              disabled={option.disabled}
              onChange={() => onChange(option.value)}
              className="sr-only"
            />
            <span className="font-button text-[0.9375rem] leading-tight">{option.label}</span>
            {option.hint && <span className="mt-1 text-sm leading-snug text-muted">{option.hint}</span>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
