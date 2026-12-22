"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useState } from "react";
import { siteConfig } from "@/config/site";
import { INTRO_SEEN_KEY } from "./intro-bootstrap";

// Three.js is only ever downloaded by someone about to watch the introduction.
const IntroScene = dynamic(() => import("./IntroScene"), { ssr: false });

type TitleMode = "pending" | "3d" | "static";

const TITLE_WAIT = 2800; // Longest we wait for 3D before showing the flat title.
const HOLD_3D = 4600;
const HOLD_STATIC = 2600;
const LEAVE = 850;

function supportsWebGL() {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

export function IntroExperience() {
  const [active, setActive] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [mode, setMode] = useState<TitleMode>("pending");
  const [use3d, setUse3d] = useState(false);

  const leave = useCallback(() => {
    const root = document.documentElement;
    if (root.dataset.intro !== "play") return;
    root.dataset.intro = "leaving";
    try {
      localStorage.setItem(INTRO_SEEN_KEY, "1");
    } catch {
      // Private browsing: the introduction simply plays again next time.
    }
    setLeaving(true);
    window.setTimeout(() => {
      delete root.dataset.intro;
      setActive(false);
    }, LEAVE);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (root.dataset.intro !== "play") return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const canUse3d = !reduced && supportsWebGL();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- whether to play is only known in the browser
    setActive(true);
    setUse3d(canUse3d);
    if (!canUse3d) setMode("static");

    const fallback = window.setTimeout(
      () => setMode((current) => (current === "pending" ? "static" : current)),
      TITLE_WAIT,
    );
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") leave();
    };
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("wheel", leave, { passive: true });
    window.addEventListener("touchmove", leave, { passive: true });
    return () => {
      window.clearTimeout(fallback);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("wheel", leave);
      window.removeEventListener("touchmove", leave);
    };
  }, [leave]);

  useEffect(() => {
    if (!active || mode === "pending") return;
    const timer = window.setTimeout(leave, mode === "3d" ? HOLD_3D : HOLD_STATIC);
    return () => window.clearTimeout(timer);
  }, [active, mode, leave]);

  const onReady = useCallback(
    () => setMode((current) => (current === "pending" ? "3d" : current)),
    [],
  );

  return (
    <div className="intro fixed inset-0 z-50 flex-col">
      {active && use3d && mode !== "static" && (
        <IntroScene text={siteConfig.name} leaving={leaving} onReady={onReady} onError={() => setMode("static")} />
      )}
      {active && mode === "static" && (
        <p className="intro-title-static display-heading absolute inset-x-0 top-1/2 -translate-y-[62%] px-5 text-center text-[clamp(4.5rem,19vw,17rem)]">
          {siteConfig.name}
        </p>
      )}
      <div className="intro-chrome container-page relative mt-auto flex justify-center pb-[12vh] text-center">
        <p className="on-video max-w-md font-ui text-base font-medium text-balance sm:text-lg">{siteConfig.tagline}</p>
      </div>
    </div>
  );
}
