import type { Tool } from "@/config/tools";
import { ToolCard } from "./ToolCard";

export function ToolGrid({ tools }: { tools: Tool[] }) {
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {tools.map((tool) => (
        <li key={tool.id} className="reveal">
          <ToolCard tool={tool} />
        </li>
      ))}
    </ul>
  );
}
