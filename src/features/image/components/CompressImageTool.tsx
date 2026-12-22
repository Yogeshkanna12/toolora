"use client";

import { useState } from "react";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { formatSize } from "@/lib/format-size";
import { compressImage, type CompressionLevel } from "../compress";
import type { ImageResult } from "../types";
import { ImageTool } from "./ImageTool";
import { NumberInput, parseWhole } from "./NumberInput";

type Choice = CompressionLevel | "limit";

/** Upload forms disagree on whether a KB is 1000 or 1024 bytes. The smaller one passes both. */
const KB = 1000;
const MIN_KB = 5;
const MAX_KB = 50_000;

function resultTitle(images: ImageResult[]): string {
  const before = images.reduce((sum, image) => sum + image.source.size, 0);
  const after = images.reduce((sum, image) => sum + image.blob.size, 0);
  const percent = Math.round((1 - after / before) * 100);
  if (percent < 1) return images.length === 1 ? "Your image is ready" : "Your images are ready";
  return images.length === 1 ? `${percent}% smaller` : `${percent}% smaller, ${formatSize(before - after)} saved`;
}

export function CompressImageTool() {
  const [choice, setChoice] = useState<Choice>("balanced");
  const [limit, setLimit] = useState("200");
  const maxKb = parseWhole(limit, MIN_KB, MAX_KB);

  return (
    <ImageTool
      verb="Compress"
      zipName="compressed-images.zip"
      ready={choice !== "limit" || Boolean(maxKb)}
      job={(file, signal) => compressImage(file, choice === "limit" ? { maxBytes: maxKb! * KB } : { level: choice }, signal)}
      title={resultTitle}
      unchanged={
        choice === "limit"
          ? { title: "Already under your limit", body: `Every image is smaller than ${maxKb} KB, so your originals are ready to use as they are.` }
          : { title: "Already compact", body: "We tried, but the new versions were not meaningfully smaller, so there is nothing to download. Keep using your originals, try a stronger level, or set a size limit." }
      }
      settings={(_, working) => (
        <>
          <OptionGroup<Choice>
            legend="Compression"
            layout="rows"
            value={choice}
            disabled={working}
            onChange={setChoice}
            options={[
              { value: "light", label: "Light", hint: "Looks the same to most eyes." },
              { value: "balanced", label: "Balanced", hint: "Good for websites, email and chat." },
              { value: "strong", label: "Strong", hint: "Smallest files. Some detail is lost." },
              { value: "limit", label: "Set a size limit", hint: "For forms that say “under 200 KB”." },
            ]}
          />
          {choice === "limit" && <NumberInput label="Largest size for each image" unit="KB" value={limit} onChange={setLimit} min={MIN_KB} max={MAX_KB} disabled={working} />}
        </>
      )}
    />
  );
}
