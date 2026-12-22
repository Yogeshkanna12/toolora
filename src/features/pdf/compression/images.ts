import type { PDFDocument, PDFObject, PDFRawStream, PDFRef } from "pdf-lib";
import { LIMITS } from "@/lib/constants";
import { readJpegInfo } from "@/lib/jpeg";
import { canvasToBlob, releaseCanvas } from "@/lib/canvas";
import { inflate } from "@/lib/zlib";
import { undoPngPredictor } from "./streams";

export type CompressionLevel = "light" | "balanced" | "strong";

export const COMPRESSION: Record<CompressionLevel, { dpi: number; quality: number }> = {
  light: { dpi: 220, quality: 0.82 },
  balanced: { dpi: 150, quality: 0.7 },
  strong: { dpi: 110, quality: 0.5 },
};

export interface ImageCandidate {
  ref: PDFRef;
  stream: PDFRawStream;
  kind: "jpeg" | "raw";
  width: number;
  height: number;
  channels: 1 | 3;
}

export interface EncodedImage {
  bytes: Uint8Array<ArrayBuffer>;
  width: number;
  height: number;
}

type PdfLib = typeof import("pdf-lib");

const MIN_BYTES = 8 * 1024;
const MAX_DECODE_PIXELS = 100_000_000;

/**
 * Finds images that can be re-encoded without changing how they are drawn.
 * Anything unusual (CMYK, spot colours, colour keys, masks) is left alone.
 */
export function findImages(document: PDFDocument, lib: PdfLib): { candidates: ImageCandidate[]; total: number } {
  const { PDFRawStream, PDFName, PDFRef } = lib;
  const { context } = document;
  const name = (value: string) => PDFName.of(value);
  const images: [PDFRef, PDFRawStream][] = [];
  const softMasks = new Set<PDFObject>();
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.dict.lookup(name("Subtype")) !== name("Image")) continue;
    images.push([ref, object]);
    for (const key of ["SMask", "Mask"]) {
      const mask = object.dict.get(name(key));
      if (mask instanceof PDFRef) softMasks.add(mask);
    }
  }
  const visible = images.filter(([ref]) => !softMasks.has(ref));
  const candidates = visible.flatMap(([ref, stream]) => {
    const candidate = inspect(ref, stream, lib);
    return candidate ? [candidate] : [];
  });
  return { candidates, total: visible.length };
}

function inspect(ref: PDFRef, stream: PDFRawStream, lib: PdfLib): ImageCandidate | null {
  const { PDFName, PDFArray, PDFNumber, PDFDict, PDFRawStream, PDFBool } = lib;
  const { dict, contents } = stream;
  const get = (key: string) => dict.lookup(PDFName.of(key));
  const number = (key: string) => {
    const value = get(key);
    return value instanceof PDFNumber ? value.asNumber() : null;
  };
  if (contents.length < MIN_BYTES) return null;
  if (get("ImageMask") === PDFBool.True || !isPlainDecode(get("Decode"), lib) || get("Mask") instanceof PDFArray) return null;
  const softMask = get("SMask");
  if (softMask instanceof PDFRawStream && softMask.dict.has(PDFName.of("Matte"))) return null;

  const width = number("Width");
  const height = number("Height");
  if (!width || !height || width * height > MAX_DECODE_PIXELS || number("BitsPerComponent") !== 8) return null;

  const channels = colourChannels(get("ColorSpace"), lib);
  if (!channels) return null;

  let filter = get("Filter");
  let parameters = get("DecodeParms");
  if (filter instanceof PDFArray) filter = filter.size() === 1 ? filter.lookup(0) : undefined;
  if (parameters instanceof PDFArray) parameters = parameters.size() ? parameters.lookup(0) : undefined;

  if (filter === PDFName.of("DCTDecode")) {
    if (parameters instanceof PDFDict && parameters.has(PDFName.of("ColorTransform"))) return null;
    const info = readJpegInfo(contents);
    if (!info || info.components !== channels || info.bitsPerComponent !== 8 || info.width !== width || info.height !== height) return null;
    return { ref, stream, kind: "jpeg", width, height, channels };
  }
  if (filter === PDFName.of("FlateDecode")) {
    return { ref, stream, kind: "raw", width, height, channels };
  }
  return null;
}

/** True when the image's Decode array is missing or the default 0-to-1 mapping. */
function isPlainDecode(decode: PDFObject | undefined, { PDFArray, PDFNumber }: PdfLib): boolean {
  if (!decode) return true;
  return decode instanceof PDFArray && decode.asArray().every((item, index) => item instanceof PDFNumber && item.asNumber() === index % 2);
}

function colourChannels(space: PDFObject | undefined, lib: PdfLib): 1 | 3 | null {
  const { PDFName, PDFArray, PDFRawStream, PDFNumber } = lib;
  if (space === PDFName.of("DeviceRGB")) return 3;
  if (space === PDFName.of("DeviceGray")) return 1;
  if (space instanceof PDFArray && space.lookup(0) === PDFName.of("ICCBased")) {
    const profile = space.lookup(1);
    const channels = profile instanceof PDFRawStream ? profile.dict.lookup(PDFName.of("N")) : null;
    const count = channels instanceof PDFNumber ? channels.asNumber() : 0;
    return count === 1 || count === 3 ? count : null;
  }
  return null;
}

/**
 * Re-encodes one image. `maxSide` is the most pixels that could be useful on
 * the document's largest page at the chosen resolution, so an image is never
 * scaled below that resolution however it is placed.
 */
export async function encodeImage(image: ImageCandidate, maxSide: number, quality: number, lib: PdfLib): Promise<EncodedImage | null> {
  const longest = Math.max(image.width, image.height);
  const scale = longest > maxSide * 1.1 ? maxSide / longest : 1;
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  if (width * height > LIMITS.canvasPixels) return null;

  const source = await decode(image, lib);
  if (!source) return null;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { alpha: false })!;
  context.imageSmoothingQuality = "high";
  context.drawImage(source, 0, 0, width, height);
  source.close();
  const blob = await canvasToBlob(canvas, "image/jpeg", quality);
  releaseCanvas(canvas);
  return { bytes: new Uint8Array(await blob.arrayBuffer()), width, height };
}

async function decode(image: ImageCandidate, lib: PdfLib): Promise<ImageBitmap | null> {
  // PDF ignores EXIF rotation and embedded profiles, so the browser must as well.
  const options: ImageBitmapOptions = { imageOrientation: "none", colorSpaceConversion: "none", premultiplyAlpha: "none" };
  if (image.kind === "jpeg") {
    const blob = new Blob([image.stream.contents as Uint8Array<ArrayBuffer>], { type: "image/jpeg" });
    const bitmap = await createImageBitmap(blob, options).catch(() => null);
    if (bitmap && (bitmap.width !== image.width || bitmap.height !== image.height)) {
      bitmap.close();
      return null;
    }
    return bitmap;
  }
  const pixels = await rawPixels(image, lib);
  return pixels && createImageBitmap(pixels, options);
}

async function rawPixels({ stream, width, height, channels }: ImageCandidate, lib: PdfLib): Promise<ImageData | null> {
  const { PDFName, PDFDict, PDFArray, PDFNumber } = lib;
  let parameters = stream.dict.lookup(PDFName.of("DecodeParms"));
  if (parameters instanceof PDFArray) parameters = parameters.size() ? parameters.lookup(0) : undefined;
  const parameter = (key: string, fallback: number) => {
    const value = parameters instanceof PDFDict ? parameters.lookup(PDFName.of(key)) : undefined;
    return value instanceof PDFNumber ? value.asNumber() : fallback;
  };
  let data: Uint8Array | null = await inflate(stream.contents).catch(() => null);
  if (!data) return null;
  const predictor = parameter("Predictor", 1);
  if (predictor >= 10) {
    if (parameter("Colors", 1) !== channels || parameter("Columns", 1) !== width || parameter("BitsPerComponent", 8) !== 8) return null;
    data = undoPngPredictor(data, width * channels, channels, height);
  } else if (predictor !== 1) {
    return null;
  }
  if (!data || data.length < width * height * channels) return null;
  const rgba = new Uint8ClampedArray(width * height * 4);
  for (let from = 0, to = 0; to < rgba.length; from += channels, to += 4) {
    rgba[to] = data[from];
    rgba[to + 1] = data[channels === 3 ? from + 1 : from];
    rgba[to + 2] = data[channels === 3 ? from + 2 : from];
    rgba[to + 3] = 255;
  }
  return new ImageData(rgba, width, height);
}

/** Lossless originals must shrink clearly before JPEG artefacts are worth it. */
export const isWorthReplacing = (image: ImageCandidate, encoded: EncodedImage) =>
  encoded.bytes.length < image.stream.contents.length * (image.kind === "jpeg" ? 0.95 : 0.7);

export function replaceImage(document: PDFDocument, image: ImageCandidate, encoded: EncodedImage, lib: PdfLib): void {
  const { PDFName, PDFNumber, PDFRawStream } = lib;
  const { dict } = image.stream;
  dict.set(PDFName.of("Width"), PDFNumber.of(encoded.width));
  dict.set(PDFName.of("Height"), PDFNumber.of(encoded.height));
  dict.set(PDFName.of("Filter"), PDFName.of("DCTDecode"));
  dict.delete(PDFName.of("DecodeParms"));
  // Browsers always write three-channel JPEGs, even from grey pixels.
  if (image.channels === 1) dict.set(PDFName.of("ColorSpace"), PDFName.of("DeviceRGB"));
  document.context.assign(image.ref, PDFRawStream.of(dict, encoded.bytes));
}
