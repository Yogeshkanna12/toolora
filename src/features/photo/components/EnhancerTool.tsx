"use client";

import { useState } from "react";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { Slider } from "@/components/ui/Slider";
import { Switch } from "@/components/ui/Switch";
import { cleanPhoto, DETAIL_PIXELS } from "../improve";
import { balanceLight } from "../light";
import { copyCanvas } from "../size";
import { PhotoTool } from "./PhotoTool";

export function EnhancerTool() {
  const [clean, setClean] = useState(true);
  const [strength, setStrength] = useState(70);
  const [detail, setDetail] = useState<keyof typeof DETAIL_PIXELS>("quick");
  const [light, setLight] = useState(true);
  return (
    <PhotoTool
      action="Enhance photo"
      title="Your photo is enhanced"
      suffix="enhanced"
      ready={clean || light}
      settings={(photo, working) => (
        <>
          <Switch label="Clean and sharpen with AI" hint="Removes grain and blocky edges, and firms up detail." checked={clean} onChange={setClean} disabled={working} />
          {clean && (
            <>
              <Slider label="Strength" value={strength} min={20} max={100} step={5} display={`${strength}%`} hint="Lower keeps more of the original texture." disabled={working} onChange={setStrength} />
              {photo.width * photo.height > DETAIL_PIXELS.quick && (
                <OptionGroup
                  legend="Detail"
                  value={detail}
                  onChange={setDetail}
                  disabled={working}
                  options={[{ value: "quick", label: "Quick" }, { value: "full", label: "Fine", hint: "Slower" }]}
                />
              )}
            </>
          )}
          <Switch label="Balance light and contrast" hint="Lifts dark photos and flat tones." checked={light} onChange={setLight} disabled={working} />
        </>
      )}
      process={async (photo, engine, context) => {
        const notes: string[] = [];
        let canvas: HTMLCanvasElement;
        if (clean) {
          const result = await cleanPhoto(engine, photo.canvas, detail, strength / 100, context);
          canvas = result.canvas;
          if (result.reduced && detail === "quick") notes.push("Quick works on a smaller copy, so very fine texture can soften. Choose Fine or a lower strength if you notice it.");
        } else canvas = copyCanvas(photo.canvas);
        if (light) balanceLight(canvas);
        return { canvas, notes };
      }}
    />
  );
}
