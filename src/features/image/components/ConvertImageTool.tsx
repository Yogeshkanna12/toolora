"use client";

import { useState } from "react";
import { OptionGroup } from "@/components/ui/OptionGroup";
import type { ImageFormat } from "@/lib/image-info";
import { convertImage, type ConvertQuality } from "../convert";
import { FORMATS } from "../types";
import { ImageTool } from "./ImageTool";

export function ConvertImageTool() {
  const [format, setFormat] = useState<ImageFormat>("jpg");
  const [quality, setQuality] = useState<ConvertQuality>("high");
  const { label } = FORMATS[format];

  return (
    <ImageTool
      verb="Convert"
      zipName={`${format}-images.zip`}
      ready
      job={(file) => convertImage(file, format, quality)}
      title={(images) => (images.length === 1 ? `Your ${label} is ready` : `${images.length} images are ready`)}
      unchanged={{ title: `Already ${label}`, body: "Your images are already in this format, so there is nothing to convert. Choose another format to continue." }}
      settings={(_, working) => (
        <>
          <OptionGroup
            legend="Convert to"
            layout="rows"
            value={format}
            disabled={working}
            onChange={setFormat}
            options={[
              { value: "jpg", label: "JPG", hint: "Opens everywhere. Best for photos." },
              { value: "png", label: "PNG", hint: "Keeps every pixel and transparency. Large for photos." },
              { value: "webp", label: "WebP", hint: "Small files for websites. Keeps transparency." },
            ]}
          />
          {format !== "png" && (
            <OptionGroup
              legend="Quality"
              value={quality}
              disabled={working}
              onChange={setQuality}
              options={[{ value: "high", label: "High" }, { value: "small", label: "Smaller file" }]}
            />
          )}
        </>
      )}
    />
  );
}
