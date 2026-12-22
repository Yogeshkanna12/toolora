"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useRef, useState, type ReactNode } from "react";
import { getTool } from "@/config/tools";
import { searchTools } from "@/lib/search";
import { PlannedCard, ToolCard } from "./ToolCard";

const examples = ["JPG to PDF", "Compress my PDF", "Convert Word document", "Reduce image size"];

/** Inline search. Shows `children` until something is typed. */
export function ToolSearch({ children }: { children: ReactNode }) {
  const router = useRouter();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const resultsRef = useRef<HTMLDivElement>(null);
  const [query, setQuery] = useState("");
  const results = useMemo(() => searchTools(query), [query]);
  const active = query.trim().length > 0;

  const clear = () => {
    setQuery("");
    inputRef.current?.focus();
  };

  return (
    <div>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const first = results.find((item) => item.href);
          if (first?.href) router.push(first.href);
        }}
      >
        <label htmlFor={inputId} className="sr-only">Search tools</label>
        <div className="relative">
          <Search aria-hidden className="pointer-events-none absolute top-1/2 left-5 size-5 -translate-y-1/2 text-accent" />
          <input
            ref={inputRef}
            id={inputId}
            type="text"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape" && query) {
                event.preventDefault();
                clear();
              }
              if (event.key === "ArrowDown") {
                const link = resultsRef.current?.querySelector("a");
                if (link) {
                  event.preventDefault();
                  link.focus();
                }
              }
            }}
            placeholder="What do you need to do?"
            className="h-16 w-full rounded-card border border-line-strong bg-surface pr-14 pl-13 text-lg transition-colors placeholder:text-muted hover:border-accent/50 focus:border-accent focus:outline-none focus-visible:outline-none"
          />
          {active && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={clear}
              className="absolute top-1/2 right-2.5 grid size-11 -translate-y-1/2 place-items-center rounded-control text-muted hover:text-white"
            >
              <X aria-hidden className="size-5" />
            </button>
          )}
        </div>
      </form>

      <div className="mt-3 flex flex-wrap items-center gap-x-5 text-sm text-muted">
        <span>Try</span>
        {examples.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => setQuery(example)}
            className="min-h-9 underline decoration-line-strong underline-offset-4 transition-colors hover:text-white hover:decoration-accent"
          >
            {example}
          </button>
        ))}
      </div>

      <p role="status" className="sr-only">
        {active && (results.length ? `${results.length} results` : "No tools found")}
      </p>

      <div ref={resultsRef} className="mt-10">
        {!active && children}
        {active && results.length > 0 && (
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {results.map((result) => (
              <li key={result.key}>
                {result.toolId ? <ToolCard tool={getTool(result.toolId)} /> : <PlannedCard {...result} />}
              </li>
            ))}
          </ul>
        )}
        {active && results.length === 0 && (
          <div className="rounded-card border border-dashed border-line-strong px-6 py-14 text-center">
            <p className="font-ui text-lg font-semibold">No tool matches “{query.trim()}”</p>
            <p className="mx-auto mt-2 max-w-md text-muted">
              Try a shorter phrase, such as “merge” or “word”, or clear the search to see everything available.
            </p>
            <button type="button" onClick={clear} className="mt-5 min-h-11 font-button text-accent underline underline-offset-4 hover:text-white">
              Clear search
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
