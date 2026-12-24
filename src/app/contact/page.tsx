import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { siteConfig } from "@/config/site";
import { FeedbackForm } from "@/features/feedback/FeedbackForm";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "Feedback",
  description: `Rate ${siteConfig.name}, share your experience, report an issue or suggest an improvement.`,
  path: "/contact",
});

export default function FeedbackPage() {
  return (
    <div className="scene">
      <div className="container-page pt-28 pb-24 md:pt-32">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "Feedback", href: "/contact" }]} />
        <div className="mt-6 grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-16">
          <div>
            <h1 className="page-enter display-heading text-[clamp(2.75rem,6vw,4.5rem)]">Your Feedback Matters</h1>
            <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted">Help us make {siteConfig.name} better. Share your experience, report an issue, or suggest an improvement.</p>
          </div>
          <div className="page-enter-late"><FeedbackForm /></div>
        </div>
      </div>
    </div>
  );
}
