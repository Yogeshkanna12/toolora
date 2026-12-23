import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ButtonLink } from "@/components/ui/Button";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "About",
  description: `Why ${siteConfig.name} is free, how it handles your files and what is planned next.`,
  path: "/about",
});

const sections = [
  {
    title: "Why it exists",
    body: [
      "Small digital chores should not need a subscription. Joining two PDFs or turning a photo into a document takes a computer a second or two, yet the search for a tool often ends in ads, upload queues, sign-up walls and limits that appear at the last step.",
      `${siteConfig.name} brings those chores together in one place that is quick to use and free for everyone.`,
    ],
  },
  {
    title: "How it stays free",
    body: [
      "Your own browser does nearly all the processing, so there are no conversion servers to pay for. The AI text, education and productivity tools use a free service from Cloudflare, which has a daily limit that all visitors share. That keeps running costs low enough to avoid charging you or showing advertisements.",
      "If the project needs support in future, it will come from sponsorships or grants, never from locking features or selling data.",
    ],
  },
  {
    title: "How your files are handled",
    body: [
      "The PDF and image tools and the AI photo and video tools read files into your browser's memory, process them there and save the result back to your device. Those files are not uploaded, stored or logged.",
      "The AI text tools (summaries, writing, translation, explanations and the thorough proofreading check) and the AI education and productivity tools work differently. They send the text you enter, or the text of a document you open, through our server to Cloudflare, the company that runs the AI.",
      "Two tools send more than text. Handwritten Notes to Digital Text sends a picture of each page, without the place and time stored in the photo. Lecture-to-Notes Converter sends the sound of a recording, and then the text made from it. Only add recordings that you are allowed to share.",
      "Each of these three, text, pages and recordings, needs your agreement of its own before the first time. We do not store or log what is sent. Cloudflare says it does not keep it after answering, except where security or the law requires it, and does not use it to train AI. Please leave out names, addresses, passwords and anything else that is private.",
      "The answers are written by AI and can be wrong. Nobody may use them to break the law, to deceive, threaten or harass people, or to make sexual content about minors.",
      "Two things are kept in your browser: your agreements for the AI tools that send something, and the photo and video AI models you have used, so that they are not downloaded again. Clearing the data for this site removes them.",
    ],
  },
  {
    title: "What comes next",
    body: [
      "PDF and image tools came first, followed by AI tools for photos, videos, text, study and work. Calculation and audio tools are planned. They will stay marked as coming soon until they actually work.",
      "The AI photo and video tools use openly available models that run in your browser. Any tool that needs a server explains what is sent and where, and asks for your permission first.",
    ],
  },
];

export default function AboutPage() {
  return (
    <div className="scene">
      <div className="container-page pt-28 pb-24 md:pt-32">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "About", href: "/about" }]} />
        <h1 className="page-enter display-heading mt-6 max-w-4xl text-[clamp(2.75rem,7vw,5rem)]">Useful things should be easy to reach.</h1>
        <div className="mt-14 divide-y divide-line border-y border-line">
          {sections.map((section) => (
            <section key={section.title} className="reveal grid gap-4 py-10 md:grid-cols-[1fr_1.7fr] md:gap-16">
              <h2 className="font-display text-3xl tracking-tight">{section.title}</h2>
              <div className="max-w-2xl space-y-4 text-lg leading-relaxed text-muted">
                {section.body.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            </section>
          ))}
        </div>
        <ButtonLink href="/tools" size="lg" className="mt-12">Explore All Tools</ButtonLink>
      </div>
    </div>
  );
}
