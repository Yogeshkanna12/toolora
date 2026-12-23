import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { getCategory } from "@/config/categories";
import { toolContent } from "@/config/tool-content";
import { getTool, type ToolId } from "@/config/tools";
import { ToolGrid } from "./ToolGrid";

/** The template every tool shares. `children` is the interactive part. */
export function ToolPage({ id, children }: { id: ToolId; children: ReactNode }) {
  const tool = getTool(id);
  const content = toolContent[id];
  const category = getCategory(tool.category);
  const heading = "display-heading text-4xl md:text-5xl";

  return (
    <div className="scene" data-scene={tool.category}>
      <div className="container-page pt-28 pb-24 md:pt-32">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: category.name, href: category.href ?? "/tools" },
            { label: tool.name, href: tool.href },
          ]}
        />
        <h1 className="page-enter display-heading mt-6 text-[clamp(2.75rem,7vw,5rem)]">{tool.name}</h1>
        <p className="page-enter-late mt-4 max-w-2xl text-lg leading-relaxed text-muted">{content.intro}</p>

        <div className="mt-10">{children}</div>

        <section className="mt-24" aria-labelledby="how">
          <h2 id="how" className={heading}>How it works</h2>
          <ol className="mt-8 grid gap-x-10 gap-y-8 border-t border-line pt-8 sm:grid-cols-2 lg:grid-cols-4">
            {content.steps.map((step, index) => (
              <li key={step.title} className="reveal">
                <span aria-hidden className="font-display text-3xl text-sun">{index + 1}</span>
                <h3 className="mt-2 font-ui text-lg font-semibold tracking-tight">{step.title}</h3>
                <p className="mt-1.5 leading-relaxed text-muted">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section className="mt-20" aria-labelledby="related">
          <h2 id="related" className={heading}>Related tools</h2>
          <div className="mt-8"><ToolGrid tools={tool.related.map(getTool)} /></div>
        </section>
      </div>
    </div>
  );
}
