import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { getCategory, type CategoryId } from "@/config/categories";
import { toolsByCategory } from "@/config/tools";
import { ToolGrid } from "./ToolGrid";

interface Props {
  id: CategoryId;
  /** Everyday needs, matched to the tool that covers them. */
  guide: { need: string; use: string }[];
}

/** Landing page for a category that has working tools. */
export function CategoryPage({ id, guide }: Props) {
  const category = getCategory(id);
  return (
    <div className="scene" data-scene={id}>
      <div className="container-page pt-28 pb-24 md:pt-32">
        <Breadcrumbs
          items={[
            { label: "Home", href: "/" },
            { label: "All tools", href: "/tools" },
            { label: category.name, href: category.href ?? "/tools" },
          ]}
        />
        <h1 className="page-enter display-heading mt-6 text-[clamp(2.75rem,7vw,5rem)]">{category.name}</h1>
        <p className="page-enter-late mt-4 mb-10 max-w-xl text-lg leading-relaxed text-muted">{category.description}</p>
        <ToolGrid tools={toolsByCategory(id)} />
        <section className="reveal mt-20" aria-labelledby="guide">
          <h2 id="guide" className="display-heading text-4xl md:text-5xl">Which one do I need?</h2>
          <dl className="mt-8 divide-y divide-line border-y border-line">
            {guide.map((row) => (
              <div key={row.need} className="grid gap-1.5 py-5 md:grid-cols-2 md:gap-10">
                <dt className="font-ui font-semibold">{row.need}</dt>
                <dd className="leading-relaxed text-muted">{row.use}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}
