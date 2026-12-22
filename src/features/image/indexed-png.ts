import { deflate } from "@/lib/zlib";
import type { IndexedImage } from "./quantize";

const SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

const crcTable = Uint32Array.from({ length: 256 }, (_, value) => {
  for (let bit = 0; bit < 8; bit++) value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value;
});

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const bytes = new Uint8Array(12 + data.length);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) bytes[4 + i] = type.charCodeAt(i);
  bytes.set(data, 8);
  view.setUint32(8 + data.length, crc32(bytes.subarray(4, 8 + data.length)));
  return bytes;
}

/** Writes a palette PNG. Canvas can only write full-colour ones. */
export async function writeIndexedPng({ palette, indices }: IndexedImage, width: number, height: number): Promise<Blob> {
  const colours = palette.length / 4;
  // See-through colours go first, because PNG only stores alpha up to the last one that needs it.
  const order = Array.from({ length: colours }, (_, i) => i).sort((a, b) => palette[a * 4 + 3] - palette[b * 4 + 3]);
  const position = new Uint8Array(colours);
  order.forEach((from, to) => (position[from] = to));
  const rgb = Uint8Array.from(order.flatMap((i) => [...palette.subarray(i * 4, i * 4 + 3)]));
  const alpha = Uint8Array.from(order.map((i) => palette[i * 4 + 3]).filter((value) => value < 255));

  const depth = colours <= 2 ? 1 : colours <= 4 ? 2 : colours <= 16 ? 4 : 8;
  const rowBytes = Math.ceil((width * depth) / 8);
  const raw = new Uint8Array((rowBytes + 1) * height); // The extra byte is "no filter".
  for (let y = 0; y < height; y++) {
    const row = y * (rowBytes + 1) + 1;
    for (let x = 0; x < width; x++) {
      const bit = x * depth;
      raw[row + (bit >> 3)] |= position[indices[y * width + x]] << (8 - depth - (bit & 7));
    }
  }

  const header = new Uint8Array(13);
  const view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header[8] = depth;
  header[9] = 3; // Palette colour.
  const parts = [Uint8Array.from(SIGNATURE), chunk("IHDR", header), chunk("PLTE", rgb)];
  if (alpha.length) parts.push(chunk("tRNS", alpha));
  parts.push(chunk("IDAT", await deflate(raw)), chunk("IEND", new Uint8Array()));
  return new Blob(parts, { type: "image/png" });
}
