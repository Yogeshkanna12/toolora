import type { UploadKind } from "@/features/study/protocol";

/** The browser makes both kinds of upload itself, so anything else was not sent by the tool. */
export function checkUpload(kind: UploadKind, bytes: Buffer): boolean {
  if (kind === "image") return bytes.length > 500 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  return (
    bytes.length > 44 + 1600 && bytes.toString("latin1", 0, 4) === "RIFF" && bytes.toString("latin1", 8, 16) === "WAVEfmt " &&
    bytes.readUInt16LE(20) === 1 && bytes.readUInt16LE(22) === 1 && bytes.readUInt32LE(24) === 16_000 && bytes.readUInt16LE(34) === 16
  );
}

/**
 * In "neurons", at the prices of December 2026: 46.63 for a minute of Whisper, and for Gemma 4
 * 9 for 1,000 tokens in and 27 for 1,000 out. A full page is estimated, Cloudflare does not say how it counts pictures.
 */
export const fileCost = (kind: UploadKind, bytes: Buffer) => (kind === "image" ? 50 : Math.ceil(((bytes.length - 44) / 32_000 / 60) * 46.63));
