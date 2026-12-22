"use client";

import { useState } from "react";
import { releaseCanvas } from "@/lib/canvas";
import { fillMask } from "../fill";
import { copyAlpha } from "../tiles";
import { fullMask, maskFor } from "../mask";
import type { Photo } from "../use-photo";
import { isPainted, MaskEditor } from "./MaskEditor";
import { PhotoTool } from "./PhotoTool";

export function ObjectRemoverTool() {
  // Remembers which photo was painted, so that a new photo starts clean.
  const [painted, setPainted] = useState<Photo | null>(null);
  return (
    <PhotoTool
      action="Remove object"
      title="Object removed"
      suffix="object-removed"
      ready={Boolean(painted)}
      editor={(photo, working) => <MaskEditor key={photo.file.name + photo.file.lastModified} photo={photo} mask={maskFor(photo)} disabled={working} onChange={(any) => setPainted(any ? photo : null)} />}
      settings={(photo) => (
        <div className="space-y-3 text-sm leading-relaxed text-muted">
          <p><strong className="font-semibold text-white">{painted === photo && isPainted(maskFor(photo)) ? "Ready when you are." : "Paint over what should go."}</strong></p>
          <p>Go a little past its edges and include its shadow. The AI then rebuilds the area from what surrounds it.</p>
          <p>Small things on grass, sky, walls or sand work best. What was hidden behind a large object can only be imagined.</p>
        </div>
      )}
      process={async (photo, engine, context) => {
        const mask = fullMask(photo);
        try {
          const canvas = await fillMask(engine, photo.canvas, mask, "Rebuilding the area", context);
          copyAlpha(photo.canvas, canvas);
          return { canvas };
        } finally {
          releaseCanvas(mask);
        }
      }}
    />
  );
}
