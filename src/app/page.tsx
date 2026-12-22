import { ArrowRight, Check } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { HeroSection } from "@/components/hero/HeroSection";
import { introBootstrapScript } from "@/components/hero/intro-bootstrap";
import { ToolGrid } from "@/components/tools/ToolGrid";
import { CategoryIcon, ToolIcon } from "@/components/tools/ToolIcon";
import { ToolSearch } from "@/components/tools/ToolSearch";
import { Badge } from "@/components/ui/Badge";
import { Faq } from "@/components/ui/Faq";
import { categories, getCategory } from "@/config/categories";
import { recentTools, tools, toolsByCategory } from "@/config/tools";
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
    body: "Every tool says what it cannot do well. If your file will not get any smaller, you will be told so instead of being shown a made-up result.",
  },
];

const privacyFacts = [
  "Documents are opened, processed and saved in your browser's memory.",
  "The site's security policy tells your browser to refuse connections to other servers, so a document cannot be sent to one.",
  "There are no analytics scripts, tracking cookies or accounts.",
  "Closing the page, or pressing Start over, discards the file.",
];

const faqs = [
  {
    question: "Is it really free?",
    answer: "Yes. Every tool and every feature is free, with no usage plan or paid tier. If the project ever needs funding, it will look to sponsorships or grants rather than charging you or showing ads.",
  },
  {
    question: "Do I need an account?",
    answer: "No. There is no sign-up at all.",
  },
  {
    question: "Do my files leave my device?",
    answer: "No. Today's tools all run inside your browser. If a future tool ever needs a server, it will say so clearly and ask before anything is sent.",
  },
  {
    question: "Is there a file size limit?",
    answer: "PDFs can be up to 150 MB, and images and Word documents up to 50 MB each. The work happens on your device, so very large files are slower on older phones.",
  },
  {
    question: "Which browsers work?",
    answer: "Current versions of Chrome, Edge, Firefox and Safari, on computers, tablets and phones.",
  },
];

const heading = "display-heading text-[clamp(2.25rem,5vw,3.75rem)]";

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

      <section id="new" className="border-y border-line bg-surface" aria-labelledby="new-heading">
        <div className="container-page grid gap-10 py-20 md:py-24 lg:grid-cols-[1fr_1.7fr] lg:gap-16">
          <div>
            <h2 id="new-heading" className={heading}>Recently added</h2>
            <p className="mt-5 max-w-sm leading-relaxed text-muted">
              PDF and image tools are here. Each tool is released only once it does the whole job.
            </p>
          </div>
          <ul className="divide-y divide-line border-y border-line">
            {recentTools.slice(0, 6).map((tool) => (
              <li key={tool.id}>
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
            <div key={category.id} className="flex flex-col rounded-panel bg-secondary p-7 md:p-8">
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
          <ul className="grid overflow-hidden rounded-panel border border-line sm:grid-cols-2 md:col-span-2 lg:grid-cols-5">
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

      <section className="container-page pb-20 md:pb-28" aria-labelledby="why">
        <h2 id="why" className={heading}>Why use {siteConfig.name}?</h2>
        <div className="mt-10 grid gap-10 border-t border-line pt-10 md:grid-cols-3 md:gap-12">
          {reasons.map((reason) => (
            <div key={reason.title}>
              <h3 className="font-display text-[1.75rem] leading-tight tracking-tight">{reason.title}</h3>
              <p className="mt-3 leading-relaxed text-muted">{reason.body}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="privacy" className="border-y border-line bg-surface" aria-labelledby="privacy-heading">
        <div className="container-page grid gap-12 py-20 md:py-24 lg:grid-cols-2 lg:gap-20">
          <div>
            <h2 id="privacy-heading" className={heading}>Your files stay yours. Literally.</h2>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-muted">
              Most online converters ask you to upload a document first. Here the tool comes to your file instead: your
              browser downloads the converter once, then does the work itself.
            </p>
          </div>
          <ul className="space-y-5 self-center">
            {privacyFacts.map((fact) => (
              <li key={fact} className="flex gap-4 leading-relaxed">
                <Check aria-hidden className="mt-1 size-5 shrink-0 text-accent" />
                {fact}
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="container-page grid gap-10 py-20 md:py-28 lg:grid-cols-[1fr_1.7fr] lg:gap-16" aria-labelledby="faq">
        <h2 id="faq" className={heading}>Questions, answered</h2>
        <Faq items={faqs} />
      </section>
    </>
  );
}
