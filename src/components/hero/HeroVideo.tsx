"use client";

import { useEffect, useRef, useState } from "react";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/cn";

/**
 * Background video. A gradient sits underneath, so a blocked autoplay, a failed
 * download, reduced motion or data saver all leave a finished-looking page.
 */
export function HeroVideo() {
  const ref = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || connection?.saveData) return;
    // React does not reliably write the muted attribute, which autoplay needs.
    video.muted = true;
    video.src = siteConfig.heroVideo;
    video.play().catch(() => {
      // Autoplay refused or the file is unavailable: the gradient stays.
    });

    // Nobody can see it once it has scrolled away, so stop decoding frames.
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) video.play().catch(() => {});
      else video.pause();
    });
    observer.observe(video);
    return () => observer.disconnect();
  }, []);

  return (
    <div aria-hidden className="hero-fallback absolute inset-0 overflow-hidden">
      <video
        ref={ref}
        autoPlay
        muted
        loop
        playsInline
        preload="none"
        tabIndex={-1}
        onPlaying={() => setPlaying(true)}
        className={cn(
          "absolute inset-0 h-full min-h-screen w-full object-cover transition-opacity duration-1000",
          playing ? "opacity-100" : "opacity-0",
        )}
      />
    </div>
  );
}
