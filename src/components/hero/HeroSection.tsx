import { ButtonLink } from "@/components/ui/Button";
import { HeroVideo } from "./HeroVideo";
import { IntroExperience } from "./IntroExperience";

export function HeroSection() {
  return (
    <section className="relative isolate flex min-h-screen flex-col overflow-hidden">
      <HeroVideo />
      <div className="after-intro container-page relative z-10 flex flex-1 flex-col items-center justify-center pt-28 pb-20 text-center">
        <p className="rounded-full border border-white/20 bg-white/10 px-4 py-2 font-button text-sm backdrop-blur-md">
          100% Free · No Ads · No Subscriptions
        </p>
        <h1 className="on-video display-heading mt-8 text-[clamp(2.75rem,8.2vw,6.75rem)]">
          <span className="block">Everything You Need.</span>
          <span className="block">Nothing You Need to Pay.</span>
        </h1>
        <p className="on-video mt-7 max-w-2xl text-lg leading-relaxed font-medium text-balance">
          Discover powerful everyday tools for documents, images, calculations, writing and productivity. Complete your
          tasks quickly, easily and completely free.
        </p>
        <div className="mt-10 flex w-full flex-col items-center justify-center gap-3 sm:w-auto sm:flex-row">
          <ButtonLink href="/tools" size="lg" className="w-full max-w-xs sm:w-auto">Explore All Tools</ButtonLink>
          <ButtonLink href="#new" variant="secondary" size="lg" className="w-full max-w-xs sm:w-auto">Discover What&apos;s New</ButtonLink>
        </div>
      </div>
      <IntroExperience />
    </section>
  );
}
