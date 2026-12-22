"use client";

import { MoveHorizontal } from "lucide-react";
import { useState } from "react";
import { useObjectUrl } from "@/lib/use-object-url";

interface Props {
  before: Blob;
  after: Blob;
  width: number;
  height: number;
}

/** Drag, or use the arrow keys, to wipe between the original and the result. */
export function CompareSlider({ before, after, width, height }: Props) {
  const [split, setSplit] = useState(50);
  const beforeUrl = useObjectUrl(before);
  const afterUrl = useObjectUrl(after);
  return (
    <figure>
      <div
        className="checkerboard relative mx-auto max-w-full overflow-hidden rounded-card has-[input:focus-visible]:outline-2 has-[input:focus-visible]:outline-offset-3 has-[input:focus-visible]:outline-accent"
        style={{ aspectRatio: `${width} / ${height}`, width: `min(100%, calc(70vh * ${width / height}))` }}
      >
        {/* eslint-disable @next/next/no-img-element -- local object URLs cannot be optimised */}
        {afterUrl && <img src={afterUrl} alt="Result" className="absolute inset-0 size-full" />}
        {beforeUrl && <img src={beforeUrl} alt="Original" className="absolute inset-0 size-full" style={{ clipPath: `inset(0 ${100 - split}% 0 0)` }} />}
        {/* eslint-enable @next/next/no-img-element */}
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
    </figure>
  );
}
