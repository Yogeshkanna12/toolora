"use client";

import { useEffect, useRef } from "react";

/**
 * The person in the valley, whose eyes and head follow the pointer. The
 * portrait is always there; the moving head is drawn on a copy of it once its
 * frames have arrived. Reduced motion, data saver, very slow connections and
 * failed downloads keep the portrait.
 */

const PORTRAIT = { src: "/hero/person-plain.webp", width: 900, height: 1066 };

/**
 * Frames of the head and neck, from fully turned to the left of the screen (0)
 * to fully turned to the right (39). The portrait itself is the one in between.
 * The eyes are part of the frames: they lead, and the head comes after.
 */
const FORWARD = 20;
const SIDES = {
  left: { src: "/hero/head-left.webp", first: 0, last: FORWARD - 1 },
  right: { src: "/hero/head-right.webp", first: FORWARD + 1, last: 39 },
};
type Side = keyof typeof SIDES;

/** Every side is one picture, with its frames row by row. */
const CELL = { columns: 5, width: 484, height: 678 };
/** Where a frame lies on the portrait. Below these rows a frame equals the portrait. */
const HEAD = { x: 208, y: 0, width: CELL.width, height: 662 };

/**
 * On the left there is a second look for every pose of the head: eyes that are already on their way back
 * while the head is still turned. Only the eyes are in this picture, two cells in a row.
 */
const EYES = { src: "/hero/head-eyes.webp", columns: 2, frames: 18, width: 484, height: 92, x: 208, y: 286 };
/** The eyes go ahead when the head has more than this many frames to go, and join it again near the end. */
const EYES_LEAVE = 3;
const EYES_JOIN = 0.75;
/** Seconds for the eyes to move over: much quicker than the head, as with real eyes. */
const EYES_TIME = 0.06;

/** How quickly the head catches up, per second. It eases in and out, and never swings past the pointer. */
const SPEED = 14;
/** A finger cannot reach the edge of a screen, so it gets the full turn a little earlier. */
const TOUCH_INSET = 0.12;

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/** 0 at the left edge, 0.5 in the middle, 1 at the right edge. The head always comes to rest on a whole frame. */
const frameAt = (position: number) =>
  Math.round(position < 0.5 ? position * 2 * FORWARD : FORWARD + (position * 2 - 1) * (SIDES.right.last - FORWARD));

type Connection = { saveData?: boolean; effectiveType?: string };

/** Resolves when the page has loaded and has nothing better to do. */
async function pageIsIdle(signal: AbortSignal) {
  if (document.readyState !== "complete") {
    await new Promise((resolve) => window.addEventListener("load", resolve, { once: true, signal }));
  }
  await new Promise<unknown>((resolve) => {
    if ("requestIdleCallback" in window) requestIdleCallback(resolve, { timeout: 1500 });
    else setTimeout(resolve, 200);
  });
}

async function loadFrames(src: string, signal: AbortSignal) {
  const response = await fetch(src, { signal, priority: "low" });
  if (!response.ok) throw new Error(`${response.status}`);
  return createImageBitmap(await response.blob());
}

/** Starts following the pointer. Returns the way to stop, which leaves the portrait. */
function followPointer(image: HTMLImageElement, section: HTMLElement) {
  const stopped = new AbortController();
  const { signal } = stopped;
  const canvas = document.createElement("canvas");
  canvas.width = PORTRAIT.width;
  canvas.height = PORTRAIT.height;
  canvas.setAttribute("aria-hidden", "true");
  const context = canvas.getContext("2d");

  const sheets: Partial<Record<Side | "eyes", ImageBitmap>> = {};
  let pointer: { x: number; y: number; touch: boolean } | null = null;
  let request = 0;
  let last = 0;
  let current = FORWARD;
  let speed = 0;
  /** 0: the eyes look where the head is going to the side. 1: they are ahead of it on the way back. */
  let ahead = 0;
  let leading = false;
  let drawn = "";

  const paint = (frame: number, opacity: number) => {
    if (!context || opacity <= 0) return;
    const { x, y, width, height } = HEAD;
    context.globalAlpha = opacity;
    if (frame === FORWARD) return context.drawImage(image, x, y, width, height, x, y, width, height);
    const side = frame < FORWARD ? "left" : "right";
    const sheet = sheets[side];
    const cell = frame - SIDES[side].first;
    if (sheet) context.drawImage(sheet, (cell % CELL.columns) * CELL.width, Math.floor(cell / CELL.columns) * CELL.height, width, height, x, y, width, height);
  };

  const paintEyes = (frame: number, opacity: number) => {
    if (!context || !sheets.eyes || opacity <= 0 || frame >= EYES.frames) return;
    const { columns, width, height, x, y } = EYES;
    context.globalAlpha = opacity;
    context.drawImage(sheets.eyes, (frame % columns) * width, Math.floor(frame / columns) * height, width, height, x, y, width, height);
  };

  const draw = () => {
    const state = `${current} ${ahead}`;
    if (!context || state === drawn) return;
    drawn = state;
    const frame = Math.floor(current);
    // On its way from one frame to the next, the first dissolves into the second.
    const along = clamp((current - frame - 0.3) / 0.4, 0, 1);
    const share = along * along * (3 - 2 * along);
    context.globalCompositeOperation = "source-over";
    context.clearRect(HEAD.x, HEAD.y, HEAD.width, HEAD.height);
    context.globalCompositeOperation = "lighter";
    paint(frame, 1 - share);
    paint(frame + 1, share);
    if (ahead > 0) {
      const over = ahead * ahead * (3 - 2 * ahead);
      context.globalCompositeOperation = "source-over";
      // Together the two cover exactly `over`, wherever he is between the frames.
      paintEyes(frame, (over * (1 - share)) / (1 - over * share || 1));
      paintEyes(frame + 1, over * share);
    }
    const nearest = String(Math.round(current));
    if (canvas.dataset.frame !== nearest) canvas.dataset.frame = nearest;
    const eyes = ahead > 0.5 ? "ahead" : "with-head";
    if (canvas.dataset.eyes !== eyes) canvas.dataset.eyes = eyes;
  };

  /** The frame for where the pointer is now. Outside the hero he faces forward. */
  const aim = () => {
    if (!pointer) return FORWARD;
    const { left, right, top, bottom, width } = section.getBoundingClientRect();
    const { x, y, touch } = pointer;
    if (x < left || x > right || y < top || y > bottom) return FORWARD;
    const inset = touch ? TOUCH_INSET : 0;
    const position = clamp(((x - left) / width - inset) / (1 - 2 * inset), 0, 1);
    return clamp(frameAt(position), sheets.left ? 0 : FORWARD, sheets.right ? SIDES.right.last : FORWARD);
  };

  const tick = (now: number) => {
    const seconds = clamp((now - last) / 1000, 0, 0.064);
    last = now;
    const target = aim();
    // A critically damped spring, solved exactly: the same on every screen, whatever its refresh rate.
    const away = current - target;
    const push = (speed + SPEED * away) * seconds;
    const decay = Math.exp(-SPEED * seconds);
    speed = (speed - SPEED * push) * decay;
    current = clamp(target + (away + push) * decay, 0, SIDES.right.last);
    const toGo = target - current;
    leading = Boolean(sheets.eyes) && current < FORWARD && toGo > (leading ? EYES_JOIN : EYES_LEAVE);
    ahead = clamp(ahead + (leading ? seconds : -seconds) / EYES_TIME, 0, 1);
    const settled = Math.abs(toGo) < 0.02 && Math.abs(speed) < 0.2 && ahead === 0;
    if (settled) {
      current = target;
      speed = 0;
    }
    draw();
    request = settled ? 0 : requestAnimationFrame(tick);
  };
  const wake = () => {
    if (request || !canvas.isConnected) return;
    last = performance.now();
    request = requestAnimationFrame(tick);
  };

  const follow = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY, touch: event.pointerType === "touch" };
    wake();
  };
  const faceForward = () => {
    pointer = null;
    wake();
  };

  // The menu lies over the hero without being part of it, so the whole window is watched, but only
  // while the hero is on the screen. A finger that lifts, or that starts to scroll, leaves the page.
  let watching: AbortController | null = null;
  const visible = new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === Boolean(watching)) return;
    watching?.abort();
    watching = null;
    if (!entry.isIntersecting) return faceForward();
    watching = new AbortController();
    const options = { passive: true, signal: watching.signal };
    window.addEventListener("pointerdown", follow, options);
    window.addEventListener("pointermove", follow, options);
    document.documentElement.addEventListener("pointerleave", faceForward, options);
    window.addEventListener("pointercancel", faceForward, options);
  });
  visible.observe(section);

  const load = async (side: Side) => {
    const sheet = await loadFrames(SIDES[side].src, signal);
    if (signal.aborted) return sheet.close();
    sheets[side] = sheet;
    if (!canvas.isConnected) {
      context?.drawImage(image, 0, 0, canvas.width, canvas.height);
      canvas.dataset.frame = String(FORWARD);
      image.after(canvas);
    }
    // The pointer may have moved while the frames were on their way.
    wake();
  };
  const start = async () => {
    await Promise.all([pageIsIdle(signal), image.decode()]);
    if (signal.aborted || !context) return;
    // First the side that he would look at now.
    const order: Side[] = pointer && pointer.x > innerWidth / 2 ? ["right", "left"] : ["left", "right"];
    // Without its frames he does not turn to that side. Without any, the portrait stays.
    for (const side of order) await load(side).catch(() => {});
    if (!sheets.left) return;
    // Without this one the eyes turn back together with the head.
    const eyes = await loadFrames(EYES.src, signal);
    if (signal.aborted) return eyes.close();
    sheets.eyes = eyes;
  };
  start().catch(() => {});

  return () => {
    stopped.abort();
    watching?.abort();
    visible.disconnect();
    cancelAnimationFrame(request);
    canvas.remove();
    sheets.left?.close();
    sheets.right?.close();
    sheets.eyes?.close();
  };
}

export function HeroPerson() {
  const portrait = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const image = portrait.current;
    const section = image?.closest("section");
    const { connection } = navigator as Navigator & { connection?: Connection };
    if (!image || !section || connection?.saveData || connection?.effectiveType?.endsWith("2g")) return;

    // The setting can change while the page is open.
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let stop: (() => void) | undefined;
    const apply = () => {
      stop?.();
      stop = reduced.matches ? undefined : followPointer(image, section);
    };
    apply();
    reduced.addEventListener("change", apply);
    return () => {
      reduced.removeEventListener("change", apply);
      stop?.();
    };
  }, []);

  return (
    <div className="after-intro hero-person">
      {/* Low priority, or every page that links here would load it in advance. */}
      {/* eslint-disable-next-line @next/next/no-img-element -- already the right size and format */}
      <img ref={portrait} src={PORTRAIT.src} alt="A young man with a leaf pin on his navy shirt, standing in the valley" width={PORTRAIT.width} height={PORTRAIT.height} fetchPriority="low" />
    </div>
  );
}
