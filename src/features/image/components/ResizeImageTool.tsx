"use client";

import { useId, useState } from "react";
import { OptionGroup } from "@/components/ui/OptionGroup";
import type { ImageItem } from "@/lib/use-image-files";
import { MAX_SIDE, planResize, resizeImage, type ResizeOptions } from "../resize";
import { ImageTool } from "./ImageTool";
import { NumberInput, parseWhole } from "./NumberInput";

const PRESETS = [
  { label: "Square post", width: 1080, height: 1080 },
  { label: "Portrait post", width: 1080, height: 1350 },
  { label: "Story or reel", width: 1080, height: 1920 },
  { label: "Full HD", width: 1920, height: 1080 },
  { label: "Link preview", width: 1200, height: 630 },
];
const MAX_PERCENT = 400;

export function ResizeImageTool() {
  const [mode, setMode] = useState<ResizeOptions["mode"]>("pixels");
  const [width, setWidth] = useState("");
  const [height, setHeight] = useState("");
  const [fit, setFit] = useState<"inside" | "crop">("inside");
  const [percent, setPercent] = useState("50");
  const presetId = useId();

  const w = parseWhole(width, 1, MAX_SIDE);
  const h = parseWhole(height, 1, MAX_SIDE);
  const share = parseWhole(percent, 1, MAX_PERCENT);
  const options: ResizeOptions | null =
    mode === "percent"
      ? share ? { mode, percent: share } : null
      : w === undefined || h === undefined || (w === null && h === null) ? null : { mode, width: w, height: h, fit };

  const describe = (item: ImageItem) => {
    if (!options || !item.width || !item.height) return undefined;
    const size = planResize({ width: item.width, height: item.height }, options);
    return `→ ${size.width} × ${size.height}`;
  };
  const preset = PRESETS.findIndex((item) => String(item.width) === width && String(item.height) === height);

  return (
    <ImageTool
      verb="Resize"
      zipName="resized-images.zip"
      ready={options !== null}
      job={(file) => resizeImage(file, options!)}
      describe={describe}
      title={(images) => (images.length === 1 ? `Resized to ${images[0].width} × ${images[0].height}` : `${images.length} images are ready`)}
      unchanged={{ title: "Already that size", body: "Your images already have these dimensions, so there is nothing to change." }}
      settings={(_, working) => (
        <>
          <OptionGroup
            legend="Resize by"
            value={mode}
            disabled={working}
            onChange={setMode}
            options={[{ value: "pixels", label: "Pixels" }, { value: "percent", label: "Percentage" }]}
          />
          {mode === "percent" ? (
            <NumberInput label="Percentage of the original" unit="%" value={percent} onChange={setPercent} max={MAX_PERCENT} disabled={working} />
          ) : (
            <>
              <div>
                <label htmlFor={presetId} className="text-sm font-medium">Common sizes</label>
                <select
                  id={presetId}
                  value={preset}
                  disabled={working}
                  onChange={(event) => {
                    const chosen = PRESETS[Number(event.target.value)];
                    if (!chosen) return;
                    setWidth(String(chosen.width));
                    setHeight(String(chosen.height));
                    setFit("crop");
                  }}
                  className="mt-2 h-11 w-full rounded-control border border-line-strong bg-background px-3 disabled:opacity-50"
                >
                  <option value={-1}>Custom</option>
                  {PRESETS.map((item, index) => <option key={item.label} value={index}>{item.label} ({item.width} × {item.height})</option>)}
                </select>
              </div>
              <div>
                <div className="flex gap-3">
                  <NumberInput label="Width" unit="px" value={width} onChange={setWidth} max={MAX_SIDE} placeholder={h ? "Auto" : ""} disabled={working} />
                  <NumberInput label="Height" unit="px" value={height} onChange={setHeight} max={MAX_SIDE} placeholder={w ? "Auto" : ""} disabled={working} />
                </div>
                <p className="mt-2 text-sm leading-snug text-muted">Fill in one side and the other follows, so nothing is stretched.</p>
              </div>
              {w && h ? (
                <OptionGroup
                  legend="If the shape is different"
                  layout="rows"
                  value={fit}
                  disabled={working}
                  onChange={setFit}
                  options={[
                    { value: "inside", label: "Keep the whole image", hint: "One side may end up shorter." },
                    { value: "crop", label: "Crop to fill", hint: "Exact size. The edges are trimmed evenly." },
                  ]}
                />
              ) : null}
            </>
          )}
        </>
      )}
    />
  );
}
