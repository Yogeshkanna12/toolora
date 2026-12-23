import { Mail } from "lucide-react";
import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { buttonClass } from "@/components/ui/Button";
import { siteConfig } from "@/config/site";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Contact",
  description: `Report a problem, suggest a tool or talk about supporting ${siteConfig.name}.`,
  path: "/contact",
});

const topics = [
  {
    title: "Report a problem",
    subject: "Problem with a tool",
    body: "Tell us which tool you used, your browser and device, and the message you saw. Please do not send private documents: a description is enough to begin with.",
  },
  {
    title: "Suggest a tool",
    subject: "Tool suggestion",
    body: "Describe the task rather than the feature. Knowing what you were trying to finish helps us build the right thing.",
  },
  {
    title: "Support the project",
    subject: "Sponsorship",
    body: "Sponsorships and grants help keep everything free. They never buy advertising space or access to anyone's data.",
  },
];

export default function ContactPage() {
  const { contactEmail } = siteConfig;
  return (
    <div className="scene">
      <div className="container-page pt-28 pb-24 md:pt-32">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Contact", href: "/contact" }]} />
        <h1 className="page-enter display-heading mt-6 text-[clamp(2.75rem,7vw,5rem)]">Contact</h1>
        {contactEmail ? (
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">
            Email is the best way to reach us: <a href={`mailto:${contactEmail}`} className="text-accent underline underline-offset-4 hover:text-white">{contactEmail}</a>
          </p>
        ) : (
          <p className="mt-5 max-w-xl rounded-card border border-warning/40 px-5 py-4 leading-relaxed">
            Our contact address is not published yet. It will appear here soon.
          </p>
        )}
        <div className="mt-14 divide-y divide-line border-y border-line">
          {topics.map((topic) => (
            <section key={topic.title} className="reveal grid gap-4 py-9 md:grid-cols-[1fr_1.7fr] md:gap-16">
              <h2 className="font-display text-3xl tracking-tight">{topic.title}</h2>
              <div className="max-w-2xl">
                <p className="text-lg leading-relaxed text-muted">{topic.body}</p>
                {contactEmail && (
                  <a href={`mailto:${contactEmail}?subject=${encodeURIComponent(topic.subject)}`} className={buttonClass("ghost", "md", "mt-5")}>
                    <Mail aria-hidden className="size-4" /> Write an email
                  </a>
                )}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
