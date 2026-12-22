"use client";

import { categories, type CategoryId } from "@/config/categories";
import { cn } from "@/lib/cn";
import { CategoryIcon } from "./ToolIcon";

export type CategoryFilter = CategoryId | "all";

interface Props {
  value: CategoryFilter;
  onChange: (value: CategoryFilter) => void;
}

export function CategoryNavigation({ value, onChange }: Props) {
  const options: { id: CategoryFilter; label: string; soon: boolean }[] = [
    { id: "all", label: "All tools", soon: false },
    ...categories.map((item) => ({ id: item.id, label: item.name, soon: !item.href })),
  ];
  return (
    <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.id}
          type="button"
          aria-pressed={value === option.id}
          onClick={() => onChange(option.id)}
          className={cn(
            "inline-flex min-h-11 items-center gap-2 rounded-full border px-4 font-button text-[0.9375rem] transition-colors",
            value === option.id
              ? "border-primary bg-primary text-white"
              : "border-line text-white/85 hover:border-line-strong hover:bg-white/5",
          )}
        >
          {option.id !== "all" && <CategoryIcon id={option.id} className="size-4" />}
          {option.label}
          {option.soon && <span className="sr-only">(coming soon)</span>}
        </button>
      ))}
    </div>
  );
}
