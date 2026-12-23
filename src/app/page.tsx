import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HeroSection } from "@/components/hero/HeroSection";
import { introBootstrapScript } from "@/components/hero/intro-bootstrap";
import { ToolGrid } from "@/components/tools/ToolGrid";
import { CategoryIcon, ToolIcon } from "@/components/tools/ToolIcon";
import { ToolSearch } from "@/components/tools/ToolSearch";
import { Badge } from "@/components/ui/Badge";
import { categories, getCategory } from "@/config/categories";
import { recentTools, tools, toolsByCategory } from "@/config/tools";
import { assetHost } from "@/config/assets";
import { siteConfig } from "@/config/site";
import { JsonLd } from "@/components/JsonLd";

export const metadata: Metadata = { alternates: { canonical: "/" } };

const reasons = [
  {
    title: "Free, without the catch",
    body: "No subscription, no trial, no locked features and no watermark on your files. There is nothing to buy, so there is nothing to upsell.",
  },
  {
    title: "Straight to the task",
    body: "Open a tool, add a file, download the result. No account to create and no advertisements to dodge on the way.",
  },
  {
    title: "Honest about limits",
    body: "If a file will not get any smaller, or a video does not answer your question, you will be told so instead of being shown a made-up result.",
  },
];

const privacyFacts = [
  "The PDF and image tools and the AI photo and video tools open, process and save files in your browser's memory. Those files are not uploaded.",
  assetHost
    ? "The site's security policy tells your browser to refuse connections to other servers. The one exception holds our AI models. It only sends files to you, and gets none of yours."
    : "The site's security policy tells your browser to refuse connections to other servers.",
  "The AI text, education and productivity tools are different. They send your text, through our server, to Cloudflare, which runs the AI. The handwriting tool also sends pictures of your pages, and the lecture tool the sound of your recording. Each asks you before the first time. We do not store any of it, and it is not used to train AI.",
  "There are no analytics scripts, tracking cookies or accounts.",
  "Closing the page, or pressing Start over, discards the file.",
];

const heading = "reveal display-heading text-[clamp(2.25rem,5vw,3.75rem)]";

export default function HomePage() {
  const live = categories.filter((category) => category.href);
  const soon = categories.filter((category) => !category.href);
  const dateFormat = new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: introBootstrapScript }} />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "WebSite",
          name: siteConfig.name,
          url: siteConfig.url,
          description: siteConfig.description,
        }}
      />
      <HeroSection />

      <section className="container-page py-20 md:py-28" aria-labelledby="find">
        <h2 id="find" className={heading}>Find it. Finish it.</h2>
        <div className="mt-8">
          <ToolSearch>
            <div className="flex items-end justify-between gap-4">
              <div>
                <h3 className="font-ui text-xl font-semibold tracking-tight">Popular tools</h3>
                <p className="mt-1 text-muted">Everyday jobs, picked by us.</p>
              </div>
              <Link href="/tools" className="inline-flex min-h-11 shrink-0 items-center gap-2 font-button text-accent transition-colors hover:text-white">
                All tools <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
            <div className="mt-6">
              <ToolGrid tools={tools.filter((tool) => tool.featured)} />
            </div>
          </ToolSearch>
        </div>
      </section>

      <section id="new" className="valley border-y border-line" aria-labelledby="new-heading">
        <div className="container-page grid gap-10 py-20 md:py-24 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
          <div>
            <h2 id="new-heading" className={heading}>Recently added</h2>
            <p className="mt-5 max-w-sm leading-relaxed text-muted">
              AI tools for studying and for work are here: lecture notes, diagrams, viva practice, handwriting, slides and product texts. They start at once, with nothing to install.
            </p>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {recentTools.slice(0, 6).map((tool) => (
              <li key={tool.id} className="reveal">
                <Link href={tool.href} className="group flex items-center gap-4 py-4 sm:gap-5">
                  <ToolIcon id={tool.id} className="size-6 shrink-0 text-accent" />
                  <span className="min-w-0 flex-1 font-ui text-lg font-semibold tracking-tight transition-colors group-hover:text-accent">{tool.name}</span>
                  <time dateTime={tool.addedAt} className="text-sm text-muted">{dateFormat.format(new Date(tool.addedAt))}</time>
                  <ArrowRight aria-hidden className="size-4 shrink-0 text-muted transition-transform duration-300 group-hover:translate-x-1 group-hover:text-white" />
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="categories" className="container-page py-20 md:py-28" aria-labelledby="categories-heading">
        <h2 id="categories-heading" className={heading}>Explore categories</h2>
        <div className="mt-10 grid gap-4 md:grid-cols-2">
          {live.map((category) => (
            <div key={category.id} data-scene={category.id} className="scene reveal flex flex-col overflow-hidden rounded-panel border border-line bg-surface p-7 md:p-8 md:last-of-type:odd:col-span-2">
              <CategoryIcon id={category.id} className="size-10 text-accent" />
              <h3 className="mt-6 font-ui text-2xl font-semibold tracking-tight">{category.name}</h3>
              <p className="mt-2 leading-relaxed text-white/75">{category.description}</p>
              <ul className="mt-6 mb-8 grid content-start gap-x-6 sm:grid-cols-2">
                {toolsByCategory(category.id).map((tool) => (
                  <li key={tool.id}>
                    <Link href={tool.href} className="inline-block py-1.5 text-white/85 underline decoration-white/25 underline-offset-4 transition-colors hover:text-white hover:decoration-accent">
                      {tool.name}
                    </Link>
                  </li>
                ))}
              </ul>
              <Link href={category.href!} className="mt-auto inline-flex min-h-11 items-center gap-2 font-button font-medium transition-colors hover:text-accent">
                Open {category.shortName} tools <ArrowRight aria-hidden className="size-4" />
              </Link>
            </div>
          ))}
          <ul className="grid overflow-hidden rounded-panel border border-line sm:grid-cols-2 md:col-span-2 lg:grid-cols-4">
            {soon.map((category) => (
              <li key={category.id} className="-mr-px -mb-px border-r border-b border-line p-6">
                <div className="flex items-start justify-between gap-3">
                  <CategoryIcon id={category.id} className="size-7 text-muted" />
                  <Badge tone="accent">Coming soon</Badge>
                </div>
                <h3 className="mt-5 font-ui text-lg font-semibold tracking-tight">{getCategory(category.id).name}</h3>
                <p className="mt-1.5 leading-relaxed text-muted">{category.description}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section id="privacy" className="valley border-y border-line" aria-labelledby="privacy-heading">
        <div className="container-page grid gap-12 py-20 md:py-24 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 id="privacy-heading" className={heading}>Your files stay yours. Literally.</h2>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
              Most online tools ask you to upload a file first. Here the tool comes to your file instead: your
              browser downloads the tool once, then does the work itself.
            </p>
          </div>
          <ul className="space-y-5 self-center">
            {privacyFacts.map((fact) => (
              <li key={fact} className="reveal flex gap-4 leading-relaxed">
                <Check aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page py-20 md:py-28" aria-labelledby="why">
        <h2 id="why" className={heading}>Why use {siteConfig.name}?</h2>
        <div className="mt-10 grid gap-10 border-t border-line pt-10 md:grid-cols-3 md:gap-12">
          {reasons.map((reason) => (
            <div key={reason.title} className="reveal">
              <h3 className="font-display text-[1.75rem] leading-tight tracking-tight">{reason.title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{reason.body}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
