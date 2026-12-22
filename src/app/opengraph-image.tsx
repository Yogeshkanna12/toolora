import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { siteConfig } from "@/config/site";

export const alt = `${siteConfig.name}. ${siteConfig.tagline}`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default async function OpenGraphImage() {
  const font = await readFile(join(process.cwd(), "public/fonts/InstrumentSerif-Regular.ttf"));
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
          padding: 80, color: "#fff", fontFamily: "Instrument Serif",
          background: "linear-gradient(135deg, #0d0b13 45%, #2b2344 80%, #7b39fc 130%)",
        }}
      >
        <div style={{ display: "flex", fontSize: 44 }}>{siteConfig.name}</div>
        <div style={{ display: "flex", flexDirection: "column", fontSize: 104, lineHeight: 1.02, letterSpacing: -2 }}>
          <span>Everything You Need.</span>
          <span>Nothing You Need to Pay.</span>
        </div>
        <div style={{ display: "flex", fontSize: 34, color: "#aaa5b7" }}>100% Free · No Ads · No Subscriptions</div>
      </div>
    ),
    { ...size, fonts: [{ name: "Instrument Serif", data: font, weight: 400, style: "normal" }] },
  );
}
