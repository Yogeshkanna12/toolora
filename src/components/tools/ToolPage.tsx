import type { ReactNode } from "react";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { Faq } from "@/components/ui/Faq";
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
    <div className="container-page pt-28 pb-24 md:pt-32">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: category.name, href: category.href ?? "/tools" },
          { label: tool.name, href: tool.href },
        ]}
      />
      <h1 className="display-heading mt-6 text-[clamp(2.75rem,7vw,5rem)]">{tool.name}</h1>
      <p className="mt-4 max-w-2xl text-lg leading-relaxed text-muted">{content.intro}</p>

      <div className="mt-10">{children}</div>

      <section className="mt-24" aria-labelledby="how">
        <h2 id="how" className={heading}>How it works</h2>
        <ol className="mt-8 grid gap-x-10 gap-y-8 border-t border-line pt-8 sm:grid-cols-2 lg:grid-cols-4">
          {content.steps.map((step, index) => (
            <li key={step.title}>
              <span aria-hidden className="font-display text-3xl text-accent">{index + 1}</span>
              <h3 className="mt-2 font-ui text-lg font-semibold tracking-tight">{step.title}</h3>
              <p className="mt-1.5 leading-relaxed text-muted">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mt-20 grid gap-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16" aria-labelledby="limits">
        <h2 id="limits" className={heading}>Good to know</h2>
        <ul className="list-disc space-y-3 pl-5 leading-relaxed text-muted marker:text-accent">
          {content.limits.map((limit) => <li key={limit} className="pl-1">{limit}</li>)}
        </ul>
      </section>

      <section className="mt-20 grid gap-6 lg:grid-cols-[1fr_1.7fr] lg:gap-16" aria-labelledby="faq">
        <h2 id="faq" className={heading}>Questions</h2>
        <Faq items={content.faqs} />
      </section>

      <section className="mt-20" aria-labelledby="related">
        <h2 id="related" className={heading}>Related tools</h2>
        <div className="mt-8"><ToolGrid tools={tool.related.map(getTool)} /></div>
      </section>
    </div>
  );
}
