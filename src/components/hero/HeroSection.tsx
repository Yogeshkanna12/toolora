import { ButtonLink } from "@/components/ui/Button";
import { tools } from "@/config/tools";
import { HeroScenery } from "./HeroScenery";
import { IntroExperience } from "./IntroExperience";

/** Fern fronds in the corners, close to the viewer. */
function Frond({ className }: { className: string }) {
  const leaves = Array.from({ length: 15 }, (_, index) => {
    const along = index / 14;
    // Points on the stem, which bends over to the right.
    const x = 20 + 92 * along ** 1.7;
    const y = 196 - 176 * along;
    const length = 44 * Math.sin(Math.PI * (0.16 + 0.8 * along)) + 5;
    const lean = 34 * along;
    return { x, y, length, lean };
  });
  return (
    <svg viewBox="-30 0 200 200" aria-hidden className={className}>
      <path d="M20 200C24 130 60 60 114 18" fill="none" stroke="currentColor" strokeWidth="2.4" />
      {leaves.flatMap(({ x, y, length, lean }, index) =>
        [-1, 1].map((side) => (
          <path
            key={`${index}${side}`}
            d={`M0 0C${(length * 0.3).toFixed(1)} -7 ${(length * 0.75).toFixed(1)} -5 ${length.toFixed(1)} 3C${(length * 0.7).toFixed(1)} 6 ${(length * 0.25).toFixed(1)} 5 0 0Z`}
            fill="currentColor"
            transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${(side < 0 ? 205 + lean : -20 + lean).toFixed(1)})`}
          />
        )),
      )}
    </svg>
  );
}

export function HeroSection() {
  return (
    <section className="hero relative isolate flex min-h-screen flex-col overflow-hidden">
      <HeroScenery />
      <div aria-hidden className="hero-shade" />
      <div className="after-intro hero-person">
        {/* Low priority, or every page that links here would load it in advance. */}
        {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
        <img src="/hero/person.webp" alt="A young man with a thin silver chain and a leaf pin on his navy shirt, standing in the valley" width={900} height={1066} fetchPriority="low" />
      </div>
      <div aria-hidden className="hero-plants">
        <Frond className="hero-frond left-[-3rem] h-40 text-[#0f2a1c] lg:h-60" />
        <Frond className="hero-frond left-8 h-28 text-[#173d28] [animation-delay:-2s] lg:h-44" />
        <Frond className="hero-frond right-[72%] h-28 text-[#12321f] [animation-delay:-4s] lg:right-[45%] lg:h-36" />
        <Frond className="hero-frond right-2 h-16 -scale-x-100 text-[#173d28] [animation-delay:-3s] lg:h-24" />
        <Frond className="hero-frond right-[-3rem] h-24 -scale-x-100 text-[#0f2a1c] [animation-delay:-1s] lg:h-32" />
      </div>
      <div className="after-intro container-page hero-copy">
        <p className="hero-line inline-flex rounded-full border border-white/20 bg-background/55 px-4 py-2 font-button text-sm">
          {tools.length} free tools in one place
        </p>
        <h1 className="hero-line on-video display-heading mt-6 text-[clamp(3rem,6.4vw,6.25rem)] [animation-delay:120ms]">
          <span className="block">Get it done.</span>
          <span className="block text-sun">Get back outside.</span>
        </h1>
        <p className="hero-line on-video mt-6 max-w-md text-lg leading-relaxed font-medium text-pretty [animation-delay:240ms]">
          PDFs, photos, videos, writing and study, sorted in minutes. No ads, no sign-up, nothing to pay.
        </p>
        <div className="hero-line mt-8 flex flex-col gap-3 [animation-delay:360ms] sm:flex-row">
          <ButtonLink href="/tools" size="lg">Explore All Tools</ButtonLink>
          <ButtonLink href="#new" variant="secondary" size="lg" className="bg-background/55">Discover What&apos;s New</ButtonLink>
        </div>
      </div>
      <IntroExperience />
    </section>
  );
}
