import { LIMITS } from "./constants";
import { ToolError } from "./errors";
import { readJpegInfo } from "./jpeg";

export type ImageFormat = "jpg" | "png" | "webp";

export interface ImageInfo {
  format: ImageFormat;
  /** Size as displayed, after any rotation stored with a photo. */
  width: number;
  height: number;
  animated: boolean;
}

const text = (bytes: Uint8Array, start: number, length: number) => String.fromCharCode(...bytes.subarray(start, start + length));

/** Tells the format from the contents, because file names are often wrong. */
export function sniffImage(head: Uint8Array): ImageFormat | null {
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpg";
  if (text(head, 0, 8) === "\x89PNG\r\n\x1a\n") return "png";
  if (text(head, 0, 4) === "RIFF" && text(head, 8, 4) === "WEBP") return "webp";
  return null;
}

/** Reads the header only, so an oversized image is caught before it is decoded. */
export function readImageInfo(bytes: Uint8Array): ImageInfo | null {
  const format = sniffImage(bytes);
  if (format === "jpg") {
    const info = readJpegInfo(bytes);
    if (!info) return null;
    const [width, height] = info.orientation >= 5 ? [info.height, info.width] : [info.width, info.height];
    return { format, width, height, animated: false };
  }
  const size = format === "png" ? readPng(bytes) : format === "webp" ? readWebp(bytes) : null;
  return format && size && size.width && size.height ? { format, ...size } : null;
}

function readPng(bytes: Uint8Array) {
  if (bytes.length < 33 || text(bytes, 12, 4) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let animated = false;
  // An animation announces itself before the first image data.
  for (let offset = 8; offset + 12 <= bytes.length; offset += 12 + view.getUint32(offset)) {
    const type = text(bytes, offset + 4, 4);
    if (type === "IDAT") break;
    if (type === "acTL") animated = true;
  }
  return { width: view.getUint32(16), height: view.getUint32(20), animated };
}

function readWebp(bytes: Uint8Array) {
  if (bytes.length < 30) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const kind = text(bytes, 12, 4);
  if (kind === "VP8X") {
    const uint24 = (offset: number) => view.getUint16(offset, true) | (bytes[offset + 2] << 16);
    return { width: uint24(24) + 1, height: uint24(27) + 1, animated: (bytes[20] & 0x02) !== 0 };
  }
  if (kind === "VP8L") {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, animated: false };
  }
  if (kind === "VP8 ") {
    return { width: view.getUint16(26, true) & 0x3fff, height: view.getUint16(28, true) & 0x3fff, animated: false };
  }
  return null;
}

export const DAMAGED = "This image is damaged.";

/** Opens an image upright, or explains in plain words why it cannot. */
export async function openImage(file: Blob): Promise<{ bitmap: ImageBitmap; info: ImageInfo }> {
  const info = readImageInfo(new Uint8Array(await file.arrayBuffer()));
  if (!info) throw new ToolError(DAMAGED);
  if (info.animated) throw new ToolError("Animated images are not supported, because only the first frame would survive.");
  if (info.width * info.height > LIMITS.imagePixels) {
    throw new ToolError(`At ${info.width} × ${info.height} pixels, this image is too large to open safely.`);
  }
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new ToolError(DAMAGED);
  });
  return { bitmap, info: { ...info, width: bitmap.width, height: bitmap.height } };
}
