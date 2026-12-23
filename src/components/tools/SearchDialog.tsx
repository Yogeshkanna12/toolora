"use client";

import { Search, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useId, useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Dialog } from "@/components/ui/Dialog";
import { getCategory } from "@/config/categories";
import { tools } from "@/config/tools";
import { cn } from "@/lib/cn";
import { searchTools, type SearchResult } from "@/lib/search";
import { CategoryIcon, ToolIcon } from "./ToolIcon";

const allTools: SearchResult[] = tools.map((tool) => ({
  key: tool.id,
  name: tool.name,
  description: tool.description,
  category: tool.category,
  categoryName: getCategory(tool.category).name,
  href: tool.href,
  toolId: tool.id,
}));

export function SearchDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      label="Search tools"
      className="mx-auto mt-[10vh] mb-auto w-[min(40rem,calc(100vw-2rem))] overflow-hidden rounded-panel border border-line-strong lit bg-surface text-white shadow-panel backdrop:bg-black/60 backdrop:backdrop-blur-sm"
    >
      <Palette onClose={onClose} />
    </Dialog>
  );
}

function Palette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const results = useMemo(() => (query.trim() ? searchTools(query) : allTools), [query]);

  const open = (result: SearchResult | undefined) => {
    if (!result?.href) return;
    onClose();
    router.push(result.href);
  };

  const move = (step: number) => {
    if (!results.length) return;
    const next = (activeIndex + step + results.length) % results.length;
    setActiveIndex(next);
    document.getElementById(`${listId}-${next}`)?.scrollIntoView({ block: "nearest" });
  };

  return (
    <>
      <div className="flex items-center gap-3 border-b border-line pr-2 pl-5">
        <Search aria-hidden className="size-5 shrink-0 text-accent" />
        <input
          autoFocus
          type="text"
          role="combobox"
          aria-label="Search tools"
          aria-expanded="true"
          aria-controls={listId}
          aria-activedescendant={results.length ? `${listId}-${activeIndex}` : undefined}
          autoComplete="off"
          placeholder="Search by name or task"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
            setActiveIndex(0);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowDown") {
              event.preventDefault();
              move(1);
            } else if (event.key === "ArrowUp") {
              event.preventDefault();
              move(-1);
            } else if (event.key === "Enter") {
              event.preventDefault();
              open(results[activeIndex]);
            }
          }}
          className="h-16 min-w-0 flex-1 bg-transparent text-lg placeholder:text-muted focus:outline-none focus-visible:outline-none"
        />
        <button type="button" aria-label="Close search" onClick={onClose} className="grid size-11 place-items-center rounded-control text-muted hover:text-white">
          <X aria-hidden className="size-5" />
        </button>
      </div>
      <ul id={listId} role="listbox" aria-label="Tools" className="max-h-[min(26rem,60vh)] overflow-y-auto p-2">
        {results.map((result, index) => (
          <li
            key={result.key}
            id={`${listId}-${index}`}
            role="option"
            aria-selected={index === activeIndex}
            aria-disabled={!result.href}
            onMouseMove={() => setActiveIndex(index)}
            onClick={() => open(result)}
            className={cn("flex items-center gap-4 rounded-control px-3 py-3", index === activeIndex && "bg-elevated", !result.href && "cursor-default")}
          >
            {result.toolId ? (
              <ToolIcon id={result.toolId} className="size-6 shrink-0 text-accent" />
            ) : (
              <CategoryIcon id={result.category} className="size-6 shrink-0 text-muted" />
            )}
            <span className="min-w-0 flex-1">
              <span className="block font-ui font-semibold">{result.name}</span>
              <span className="block truncate text-sm text-muted">{result.description}</span>
            </span>
            {!result.href && <Badge tone="accent">Coming soon</Badge>}
          </li>
        ))}
      </ul>
      {results.length === 0 && (
        <p className="px-6 pt-4 pb-10 text-center text-muted">No tool matches “{query.trim()}”. Try “merge” or “word”.</p>
      )}
      <p role="status" className="sr-only">{results.length} results</p>
    </>
  );
}
