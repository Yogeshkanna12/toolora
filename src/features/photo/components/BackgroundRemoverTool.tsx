"use client";

import { useState } from "react";
import { OptionGroup } from "@/components/ui/OptionGroup";
import { removeBackground } from "../cutout";
import { PhotoTool } from "./PhotoTool";

type Backdrop = "none" | "white" | "black";

export function BackgroundRemoverTool() {
  const [backdrop, setBackdrop] = useState<Backdrop>("none");
  return (
    <PhotoTool
      action="Remove background"
      title="Background removed"
      suffix="no-background"
      output="png"
      settings={(_, working) => (
        <OptionGroup
          legend="New background"
          layout="rows"
          value={backdrop}
          onChange={setBackdrop}
          disabled={working}
          options={[
            { value: "none", label: "Transparent", hint: "Place the subject on anything you like." },
            { value: "white", label: "White", hint: "For shops and ID-style pictures." },
            { value: "black", label: "Black" },
          ]}
        />
      )}
      process={async (photo, engine, context) => {
        const canvas = await removeBackground(engine, photo.canvas, context);
        if (backdrop !== "none") {
          const draw = canvas.getContext("2d")!;
          draw.globalCompositeOperation = "destination-over";
          draw.fillStyle = backdrop;
          draw.fillRect(0, 0, canvas.width, canvas.height);
        }
        return { canvas };
      }}
    />
  );
}
