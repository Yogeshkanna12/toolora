import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ToolGrid } from "@/components/tools/ToolGrid";
import { getCategory } from "@/config/categories";
import { toolsByCategory } from "@/config/tools";
import { pageMetadata } from "@/lib/metadata";

const category = getCategory("pdf");

export const metadata = pageMetadata({
  title: "Free PDF and document tools",
  description:
    "Six free PDF tools that run in your browser: JPG to PDF, PDF to JPG, merge and split, compress, Word to PDF and PDF to Word.",
  path: "/tools/pdf",
});

const guide = [
  { need: "Send several documents as one attachment", use: "Merge them, then compress the result if it is too large to email." },
  { need: "Hand in photographed pages", use: "Use JPG to PDF. It keeps your page order and turns sideways phone photos upright." },
  { need: "Share only part of a long PDF", use: "Split it by page range, so nobody receives pages they should not see." },
  { need: "Edit a PDF you no longer have the original of", use: "Rebuild it with PDF to Word, tidy it up, and convert it back." },
];

export default function PdfToolsPage() {
  return (
    <div className="container-page pt-28 pb-24 md:pt-32">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/" },
          { label: "All tools", href: "/tools" },
          { label: category.name, href: "/tools/pdf" },
        ]}
      />
      <h1 className="display-heading mt-6 text-[clamp(2.75rem,7vw,5rem)]">{category.name}</h1>
      <p className="mt-4 mb-10 max-w-xl text-lg leading-relaxed text-muted">{category.description}</p>
      <ToolGrid tools={toolsByCategory("pdf")} />
      <section className="mt-20" aria-labelledby="guide">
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
  );
}
