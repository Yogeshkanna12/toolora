"use client";

import { Check } from "lucide-react";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { useId, useState } from "react";
import { cn } from "@/lib/cn";
import { formatPageRanges, parsePageRanges } from "../utils/page-ranges";
import { PdfThumbnail } from "./PdfThumbnail";

interface Props {
  document: PDFDocumentProxy;
  selected: ReadonlySet<number>;
  onChange: (selected: Set<number>) => void;
  disabled?: boolean;
}

export const allPages = (count: number) => new Set(Array.from({ length: count }, (_, index) => index + 1));

/** Page previews with checkboxes. */
export function PageSelector({ document, selected, onChange, disabled }: Props) {
  const pages = [...allPages(document.numPages)];
  const toggle = (page: number) => {
    const next = new Set(selected);
    if (!next.delete(page)) next.add(page);
    onChange(next);
  };
  return (
    <fieldset disabled={disabled} className="min-w-0 rounded-card border border-line p-4">
      <legend className="sr-only">Pages</legend>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <p className="text-sm text-muted" role="status">{selected.size} of {document.numPages} selected</p>
        <div className="flex gap-1 font-button text-sm">
          <button type="button" onClick={() => onChange(new Set(pages))} className="min-h-10 px-2.5 text-accent hover:text-white">Select all</button>
          <button type="button" onClick={() => onChange(new Set())} className="min-h-10 px-2.5 text-accent hover:text-white">Clear</button>
        </div>
      </div>
      <ul className="mt-3 grid max-h-[34rem] grid-cols-[repeat(auto-fill,minmax(7.5rem,1fr))] gap-3 overflow-y-auto p-1">
        {pages.map((page) => {
          const checked = selected.has(page);
          return (
            <li key={page}>
              <label
                className={cn(
                  "relative block cursor-pointer rounded-control border p-2 transition-colors",
                  "has-focus-visible:outline-2 has-focus-visible:outline-accent",
                  checked ? "border-primary bg-primary/15" : "border-line hover:border-line-strong",
                )}
              >
                <input type="checkbox" checked={checked} onChange={() => toggle(page)} aria-label={`Page ${page}`} className="sr-only" />
                <PdfThumbnail document={document} page={page} className={cn("transition-opacity", !checked && "opacity-60")} />
                <span className="mt-2 flex items-center justify-between text-sm tabular-nums">
                  {page}
                  <span aria-hidden className={cn("grid size-5 place-items-center rounded-xs border", checked ? "border-primary bg-primary" : "border-line-strong")}>
                    {checked && <Check className="size-3.5" strokeWidth={3} />}
                  </span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </fieldset>
  );
}

interface RangeProps {
  pageCount: number;
  selected: ReadonlySet<number>;
  onChange: (selected: Set<number>) => void;
  disabled?: boolean;
}

/** Text box that stays in step with the page previews. */
export function PageRangeInput({ pageCount, selected, onChange, disabled }: RangeProps) {
  const id = useId();
  // While someone is typing, show their text; otherwise mirror the selection.
  const [draft, setDraft] = useState<string | null>(null);
  const parsed = draft?.trim() ? parsePageRanges(draft, pageCount) : null;
  const error = parsed && !parsed.ok ? parsed.message : null;
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">Pages</label>
      <input
        id={id}
        type="text"
        disabled={disabled}
        value={draft ?? formatPageRanges(selected)}
        placeholder="1-3, 5"
        autoComplete="off"
        aria-invalid={Boolean(error)}
        aria-describedby={`${id}-help`}
        onChange={(event) => {
          setDraft(event.target.value);
          const result = parsePageRanges(event.target.value, pageCount);
          if (result.ok) onChange(new Set(result.pages));
          else if (!event.target.value.trim()) onChange(new Set());
        }}
        onBlur={() => !error && setDraft(null)}
        className="mt-2 h-11 w-full rounded-control border border-line-strong bg-background px-3 aria-invalid:border-danger disabled:opacity-50"
      />
      <p id={`${id}-help`} role={error ? "alert" : undefined} className={cn("mt-1.5 text-sm", error ? "text-danger" : "text-muted")}>
        {error ?? "For example 1-3, 5, 8-10"}
      </p>
    </div>
  );
}
