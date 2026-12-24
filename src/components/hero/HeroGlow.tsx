"use client";

import { useSyncExternalStore } from "react";
import GlowCursor from "@/components/ui/GlowCursor";

/** A device with a real cursor, whose owner has not asked for less movement. */
const CURSOR = "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)";

const subscribe = (changed: () => void) => {
  const cursor = matchMedia(CURSOR);
  const intro = new MutationObserver(changed);
  cursor.addEventListener("change", changed);
  intro.observe(document.documentElement, { attributeFilter: ["data-intro"] });
  return () => {
    cursor.removeEventListener("change", changed);
    intro.disconnect();
  };
};

/** The 3D introduction covers the hero, so leave the graphics chip to it. */
const wanted = () => matchMedia(CURSOR).matches && document.documentElement.dataset.intro !== "play";

/** Light that follows the cursor over the valley, behind the words and buttons. */
export function HeroGlow() {
  const shown = useSyncExternalStore(subscribe, wanted, () => false);
  if (!shown) return null;
  return (
    <GlowCursor
      aria-hidden
      className="hero-glow"
      color="#84cc16"
      intensity={1.4}
      trailWidth={3}
      linger={1.4}
      glow={1.5}
      clickBurst
      theme="dark"
      quality="medium"
      maxDevicePixelRatio={1.5}
    />
  );
}
