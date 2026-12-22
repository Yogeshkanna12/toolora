"use client";

import { useState } from "react";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { ToolError } from "@/lib/errors";
import { copyAlpha, redraw } from "../tiles";
import type { Photo } from "../use-photo";
import { PhotoTool } from "./PhotoTool";

const LIMIT = 50_000_000;
const size = (photo: Photo, scale: number) => `${photo.width * scale} × ${photo.height * scale}`;
const fits = (photo: Photo, scale: number) => photo.width * photo.height * scale * scale <= LIMIT && Math.max(photo.width, photo.height) * scale <= 12_000;

export function UpscalerTool() {
  const [choice, setChoice] = useState<"2" | "4">("2");
  const scaleFor = (photo: Photo) => (choice === "4" && fits(photo, 4) ? 4 : 2);
  return (
    <PhotoTool
      action="Upscale photo"
      title="Your larger photo is ready"
      suffix="upscaled"
      settings={(photo, working) => (
        <>
          <OptionGroup
            legend="Output size"
            layout="rows"
            value={String(scaleFor(photo)) as "2" | "4"}
            onChange={setChoice}
            disabled={working}
            options={[
              { value: "2", label: "2× larger", hint: fits(photo, 2) ? size(photo, 2) : "This photo is already too large to double.", disabled: !fits(photo, 2) },
              { value: "4", label: "4× larger", hint: fits(photo, 4) ? size(photo, 4) : `Would pass the limit of ${LIMIT / 1e6} megapixels.`, disabled: !fits(photo, 4) },
            ]}
          />
          <p className="text-sm leading-relaxed text-muted">The AI draws likely edges and texture. It cannot recover a face or text that was never captured.</p>
        </>
      )}
      process={async (photo, engine, context) => {
        const scale = scaleFor(photo);
        if (!fits(photo, scale)) {
          throw new ToolError(`This photo is already ${size(photo, 1)}. Doubling it would pass the limit of ${LIMIT / 1e6} megapixels.`);
        }
        const canvas = await redraw(engine, "upscale", photo.canvas, scale, context);
        copyAlpha(photo.canvas, canvas);
        return { canvas };
      }}
    />
  );
}
