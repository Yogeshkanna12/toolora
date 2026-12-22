"use client";

import { MoveHorizontal } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { Preview } from "../restore";
import type { Settings } from "../restore/mix";

/** Wipes between the photo and its restored version, which follows the settings while they change. */
export function RestoredView({ name, preview, settings }: { name: string; preview: Preview; settings: Settings }) {
  const before = useRef<HTMLCanvasElement>(null);
  const after = useRef<HTMLCanvasElement>(null);
  const [split, setSplit] = useState(50);
  const { width, height } = preview;

  useEffect(() => {
    const image = new ImageData(width, height);
    image.data.set(preview.original);
    before.current!.getContext("2d")!.putImageData(image, 0, 0);
  }, [preview, width, height]);

  useEffect(() => {
    const frame = requestAnimationFrame(() => preview.draw(after.current!, settings));
    return () => cancelAnimationFrame(frame);
  }, [preview, settings]);

  return (
    <div
      className="checkerboard relative mx-auto max-w-full overflow-hidden rounded-card has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-accent"
      style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(75vh * ${width / height}))` }}
    >
      <canvas ref={after} width={width} height={height} role="img" aria-label={`${name}, restored`} className="absolute inset-0 size-full" />
      <canvas ref={before} width={width} height={height} role="img" aria-label={`${name}, original`} className="absolute inset-0 size-full" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />
      <span aria-hidden className="pointer-events-none absolute top-3 left-3 rounded-full bg-background/80 px-3 py-1 font-button text-sm" style={{ opacity: split > 15 ? 1 : 0 }}>Before</span>
      <span aria-hidden className="pointer-events-none absolute top-3 right-3 rounded-full bg-background/80 px-3 py-1 font-button text-sm" style={{ opacity: split < 85 ? 1 : 0 }}>After</span>
      <div aria-hidden className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-white" style={{ left: `${split}%` }}>
        <span className="absolute top-1/2 left-1/2 grid size-11 -translate-1/2 place-items-center rounded-full bg-white text-background"><MoveHorizontal className="size-5" /></span>
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={split}
        aria-label="Compare before and after"
        aria-valuetext={`${split}% original`}
        onChange={(event) => setSplit(Number(event.target.value))}
        className="absolute inset-0 size-full cursor-ew-resize touch-pan-y opacity-0"
      />
    </div>
  );
}
