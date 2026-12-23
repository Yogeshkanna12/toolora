import { Breadcrumbs } from "@/components/layout/Breadcrumbs";
import { ToolExplorer } from "@/components/tools/ToolExplorer";
import { pageMetadata } from "@/lib/metadata";

export const metadata = pageMetadata({
  title: "All free tools",
  description:
    "Search every tool by name or task. Convert, merge, split and compress documents in your browser, free and without an account.",
  path: "/tools",
});

export default function ToolsPage() {
  return (
    <div className="scene">
      <div className="container-page pt-28 pb-24 md:pt-32">
        <Breadcrumbs items={[{ label: "Home", href: "/" }, { label: "All tools", href: "/tools" }]} />
        <h1 className="page-enter display-heading mt-6 text-[clamp(2.75rem,7vw,5rem)]">All tools</h1>
        <p className="page-enter-late mt-4 mb-10 max-w-xl text-lg leading-relaxed text-muted">
          Search by name or by what you want to get done.
        </p>
        <ToolExplorer />
      </div>
    </div>
  );
}
