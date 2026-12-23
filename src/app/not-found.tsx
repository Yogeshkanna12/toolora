import { ButtonLink } from "@/components/ui/Button";

export default function NotFound() {
  return (
    <div className="scene">
      <div className="container-page flex min-h-[75vh] flex-col items-center justify-center py-32 text-center">
        <h1 className="display-heading text-[clamp(2.75rem,7vw,5rem)]">This page isn&apos;t here</h1>
        <p className="mt-4 max-w-md text-lg text-muted">The link may be old or mistyped. The tools are all still where you left them.</p>
        <ButtonLink href="/tools" size="lg" className="mt-9">See all tools</ButtonLink>
      </div>
    </div>
  );
}
