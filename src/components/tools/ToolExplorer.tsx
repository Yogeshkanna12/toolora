"use client";

import { useState } from "react";
import { categories } from "@/config/categories";
import { toolsByCategory } from "@/config/tools";
import { CategoryNavigation, type CategoryFilter } from "./CategoryNavigation";
import { ToolCard } from "./ToolCard";
import { ToolSearch } from "./ToolSearch";

/** The full dashboard: search, category filter and every tool. */
export function ToolExplorer() {
  const [filter, setFilter] = useState<CategoryFilter>("all");
  const visible = categories.filter((category) => filter === "all" || category.id === filter);

  return (
    <ToolSearch>
      <CategoryNavigation value={filter} onChange={setFilter} />
      {visible.map((category) => (
        <section key={category.id} className="mt-12" aria-labelledby={`live-${category.id}`}>
          <h2 id={`live-${category.id}`} className="font-ui text-2xl font-semibold tracking-tight">{category.name}</h2>
          <p className="mt-2 text-muted">{category.description}</p>
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {toolsByCategory(category.id).map((tool) => (
              <li key={tool.id} className="reveal"><ToolCard tool={tool} /></li>
            ))}
          </ul>
        </section>
      ))}
    </ToolSearch>
  );
}
