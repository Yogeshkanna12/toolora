import { ArrowRight, ArrowUpRight } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { getCategory } from "@/config/categories";
import type { Tool } from "@/config/tools";
import { ToolIcon } from "./ToolIcon";

export function ToolCard({ tool }: { tool: Tool }) {
  const category = getCategory(tool.category);
  return (
    <Link
      href={tool.href}
      className="group flex h-full min-h-60 flex-col rounded-card lit border border-line bg-surface p-6 transition-[transform,background-color,border-color,box-shadow] duration-300 ease-out-soft hover:-translate-y-1 hover:border-accent/45 hover:bg-elevated hover:shadow-lift active:translate-y-0"
    >
      <span className="flex items-start justify-between gap-4">
        <ToolIcon id={tool.id} className="size-8 text-accent transition-transform duration-300 ease-out-soft group-hover:-translate-y-0.5 group-hover:scale-110" />
        <Badge>{category.label ?? category.name}</Badge>
      </span>
      <span className="mt-auto flex items-center gap-2 pt-8 font-button text-sm text-muted">
        {tool.from}
        <ArrowRight aria-hidden className="size-3.5 text-accent transition-transform duration-300 group-hover:translate-x-0.5" />
        <span className="sr-only">to</span>
        {tool.to}
      </span>
      <span className="mt-1.5 flex items-center justify-between gap-3">
        <span className="font-ui text-xl font-semibold tracking-tight">{tool.name}</span>
        <ArrowUpRight aria-hidden className="size-5 shrink-0 text-muted transition-[color,transform] duration-300 ease-out-soft group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-sun" />
      </span>
      <span className="mt-2 text-[0.9375rem] leading-relaxed text-muted">{tool.description}</span>
    </Link>
  );
}
