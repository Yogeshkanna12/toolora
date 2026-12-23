"use client";

import { useEffect, useRef } from "react";

/**
 * The person in the valley, whose head follows the pointer. The portrait is
 * always there; the moving head is drawn on a copy of it once its frames have
 * arrived. Reduced motion, data saver and failed downloads keep the portrait.
 */

const PORTRAIT = { src: "/hero/person.webp", width: 900, height: 1066 };

/** One picture holding every frame of the head and neck, row by row. */
const SHEET = {
  src: "/hero/head-turn.webp",
  columns: 8,
  /** From fully turned to the left of the screen, past facing forward, to fully turned to the right. */
  frames: 40,
  /** The portrait itself. */
  forward: 20,
  width: 484,
  height: 678,
  /** Where a frame lies on the portrait. */
  x: 208,
  y: 0,
  /** The last rows of a frame fade out over the portrait's own neck and collar. */
  fade: 16,
};

/** The pointer turns the head between these parts of the hero's width. */
const START = 0.14;
const END = 0.86;
/** Share of the remaining way covered in one frame of a 60 Hz screen. */
const SMOOTHING = 0.14;

/** 0 at the left end, 0.5 in the middle, 1 at the right end. */
const frameAt = (position: number) =>
  position < 0.5 ? position * 2 * SHEET.forward : SHEET.forward + (position * 2 - 1) * (SHEET.frames - 1 - SHEET.forward);

export function HeroPerson() {
  const portrait = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = portrait.current;
    const section = image?.closest("section");
    if (!image || !section) return;
    const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches || connection?.saveData) return;

    const stopped = new AbortController();
    const { signal } = stopped;
    const canvas = document.createElement("canvas");
    canvas.width = PORTRAIT.width;
    canvas.height = PORTRAIT.height;
    canvas.setAttribute("aria-hidden", "true");
    const context = canvas.getContext("2d");
    if (!context) return;

    let sheet: ImageBitmap | null = null;
    let request = 0;
    let last = 0;
    let current = SHEET.forward;
    let target = SHEET.forward;
    let drawn = -1;

    const draw = () => {
      const frame = Math.round(current);
      if (!sheet || frame === drawn) return;
      drawn = frame;
      const { x, y, width, height, columns, fade } = SHEET;
      context.clearRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      context.clearRect(x, y, width, height - fade);
      context.drawImage(sheet, (frame % columns) * width, Math.floor(frame / columns) * height, width, height, x, y, width, height);
      canvas.dataset.frame = String(frame);
    };

    const tick = (now: number) => {
      // The same speed on every screen, whatever its refresh rate.
      const steps = Math.min(4, (now - last) / (1000 / 60));
      last = now;
      current += (target - current) * (1 - (1 - SMOOTHING) ** steps);
      const settled = Math.abs(target - current) < 0.05;
      if (settled) current = target;
      draw();
      request = settled ? 0 : requestAnimationFrame(tick);
    };
    const turnTo = (frame: number) => {
      target = frame;
      if (request || !sheet || target === current) return;
      last = performance.now();
      request = requestAnimationFrame(tick);
    };

    const follow = (event: PointerEvent) => {
      const { left, width } = section.getBoundingClientRect();
      const across = (event.clientX - left) / width;
      turnTo(frameAt(Math.min(1, Math.max(0, (across - START) / (END - START)))));
    };
    const faceForward = () => turnTo(SHEET.forward);
    const options = { passive: true, signal };
    section.addEventListener("pointerdown", follow, options);
    section.addEventListener("pointermove", follow, options);
    // A finger that lifts, or that starts to scroll, leaves the hero as well.
    section.addEventListener("pointerleave", faceForward, options);
    section.addEventListener("pointercancel", faceForward, options);

    Promise.all([
      fetch(SHEET.src, { signal, priority: "low" }).then((response) => {
        if (!response.ok) throw new Error(`${response.status}`);
        return response.blob();
      }).then((blob) => createImageBitmap(blob)),
      image.decode(),
    ])
      .then(([frames]) => {
        if (signal.aborted) return frames.close();
        sheet = frames;
        draw();
        image.after(canvas);
        // The pointer may have moved while the frames were on their way.
        turnTo(target);
      })
      .catch(() => {
        // The portrait stays.
      });

    return () => {
      stopped.abort();
      cancelAnimationFrame(request);
      sheet?.close();
      sheet = null;
      canvas.remove();
    };
  }, []);

  return (
    <div className="after-intro hero-person">
      {/* Low priority, or every page that links here would load it in advance. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img ref={portrait} src={PORTRAIT.src} alt="A young man with a thin silver chain and a leaf pin on his navy shirt, standing in the valley" width={PORTRAIT.width} height={PORTRAIT.height} fetchPriority="low" />
    </div>
  );
}
