"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";
import { RATINGS } from "./feedback";

interface Props {
  /** 0 while nothing is chosen. */
  value: number;
  onChange: (value: number) => void;
  disabled: boolean;
  error?: string;
}

/** Five radio buttons drawn as stars, so arrow keys and screen readers work as people expect. */
export function StarRating({ value, onChange, disabled, error }: Props) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <fieldset role="radiogroup" aria-invalid={Boolean(error)} aria-required disabled={disabled} aria-describedby={error ? "rating-error" : undefined}>
      <legend className="font-ui text-sm font-medium">Your rating</legend>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <div className="-mx-1.5 flex" onPointerLeave={() => setHover(0)}>
          {RATINGS.map((label, i) => (
            <label key={label} onPointerEnter={(event) => { if (event.pointerType === "mouse" && !disabled) setHover(i + 1); }} className="relative grid size-11 place-items-center rounded-control has-focus-visible:outline-2 has-focus-visible:outline-accent sm:size-12">
              <input
                type="radio"
                name="rating"
                value={i + 1}
                checked={value === i + 1}
                onChange={() => onChange(i + 1)}
                aria-label={`${i + 1} ${i ? "stars" : "star"}, ${label}`}
                required
                className="absolute inset-0 cursor-pointer opacity-0"
              />
              <Star
                aria-hidden
                strokeWidth={1.5}
                className={cn("pointer-events-none size-8 transition-[color,fill,transform] duration-200 ease-out-soft", i < shown ? "fill-sun text-sun" : "fill-transparent text-muted", hover === i + 1 && "motion-safe:scale-110")}
              />
            </label>
          ))}
        </div>
        <p aria-hidden className={cn("font-ui text-[0.9375rem]", shown ? "text-sun" : "text-muted")}>{shown ? `${shown} — ${RATINGS[shown - 1]}` : "Choose 1 to 5 stars"}</p>
      </div>
      {error && <p id="rating-error" className="mt-1.5 text-sm text-danger">{error}</p>}
    </fieldset>
  );
}
