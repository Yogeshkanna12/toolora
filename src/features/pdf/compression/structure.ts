import type { PDFDocument, PDFObject, PDFRawStream, PDFRef } from "pdf-lib";
import { yieldToBrowser } from "@/lib/errors";
import { deflate } from "@/lib/zlib";

type PdfLib = typeof import("pdf-lib");

/** Filters whose output is plain bytes that Flate usually packs better. */
const REPLACEABLE_FILTERS = ["ASCII85Decode", "ASCIIHexDecode", "LZWDecode", "RunLengthDecode"];

/**
 * Lossless clean-up: drops metadata, thumbnails and unreachable objects, packs
 * unpacked streams, and stores identical streams once.
 */
export async function optimiseStructure(document: PDFDocument, lib: PdfLib): Promise<void> {
  removeMetadata(document, lib);
  removeUnreachable(document, lib);
  removeTextArmour(document, lib);
  await packStreams(document, lib);
  await mergeDuplicates(document, lib);
  removeUnreachable(document, lib);
}

function removeMetadata(document: PDFDocument, { PDFName, PDFDict }: PdfLib): void {
  const { context, catalog } = document;
  for (const key of ["Metadata", "PieceInfo"]) catalog.delete(PDFName.of(key));
  for (const page of document.getPages()) {
    for (const key of ["Metadata", "PieceInfo", "Thumb"]) page.node.delete(PDFName.of(key));
  }
  const info = context.lookup(context.trailerInfo.Info);
  if (info instanceof PDFDict) {
    // The title stays: screen readers and browser tabs use it.
    for (const key of info.keys()) if (key !== PDFName.of("Title")) info.delete(key);
  }
}

function children(object: PDFObject, { PDFDict, PDFArray, PDFStream }: PdfLib): PDFObject[] {
  if (object instanceof PDFDict) return object.values();
  if (object instanceof PDFArray) return object.asArray();
  if (object instanceof PDFStream) return object.dict.values();
  return [];
}

function removeUnreachable(document: PDFDocument, lib: PdfLib): void {
  const { context } = document;
  const { Root, Info, ID } = context.trailerInfo;
  const reached = new Set<PDFObject>();
  const stack = [Root, Info, ID].filter((item): item is PDFObject => Boolean(item));
  while (stack.length) {
    const object = stack.pop()!;
    if (object instanceof lib.PDFRef) {
      if (reached.has(object)) continue;
      reached.add(object);
      const target = context.lookup(object);
      if (target) stack.push(target);
    } else {
      stack.push(...children(object, lib));
    }
  }
  for (const [ref] of context.enumerateIndirectObjects()) {
    if (!reached.has(ref)) context.delete(ref);
  }
}

/**
 * Some programs wrap already compressed images in a text encoding that makes
 * them a quarter larger. Taking that layer off changes nothing else, and lets
 * the image step recognise what is inside.
 */
function removeTextArmour(document: PDFDocument, lib: PdfLib): void {
  const { PDFName, PDFArray, PDFRawStream, decodePDFRawStream } = lib;
  const { context } = document;
  const armour = [PDFName.of("ASCII85Decode"), PDFName.of("ASCIIHexDecode")];
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream)) continue;
    const filters = object.dict.lookup(PDFName.of("Filter"));
    if (!(filters instanceof PDFArray) || filters.size() < 2) continue;
    const [outer, ...inner] = Array.from({ length: filters.size() }, (_, index) => filters.lookup(index));
    if (!armour.some((name) => name === outer)) continue;
    const parameters = object.dict.lookup(PDFName.of("DecodeParms"));
    // With several filters the parameters must be a list, one entry per filter.
    if (parameters && !(parameters instanceof PDFArray && parameters.size() === filters.size())) continue;
    try {
      const bytes = decodePDFRawStream(PDFRawStream.of(context.obj({ Filter: outer }), object.contents)).decode();
      const dict = object.dict.clone(context);
      dict.set(PDFName.of("Filter"), context.obj(inner));
      if (parameters instanceof PDFArray) dict.set(PDFName.of("DecodeParms"), context.obj(parameters.asArray().slice(1)));
      context.assign(ref, PDFRawStream.of(dict, bytes));
    } catch {
      // Kept exactly as it was.
    }
  }
}

async function packStreams(document: PDFDocument, lib: PdfLib): Promise<void> {
  const { PDFName, PDFArray, PDFRawStream, decodePDFRawStream } = lib;
  const filterKey = PDFName.of("Filter");
  for (const [ref, object] of document.context.enumerateIndirectObjects()) {
    if (!(object instanceof PDFRawStream) || object.contents.length < 256) continue;
    if (object.dict.has(PDFName.of("DecodeParms"))) continue;
    const filter = object.dict.lookup(filterKey);
    const filters = filter instanceof PDFArray ? filter.asArray() : filter ? [filter] : [];
    const replaceable = filters.every((item) => REPLACEABLE_FILTERS.some((known) => PDFName.of(known) === item));
    if (!replaceable) continue;
    try {
      const plain = filters.length ? decodePDFRawStream(object).decode() : object.contents;
      const packed = await deflate(plain);
      if (packed.length >= object.contents.length) continue;
      object.dict.set(filterKey, PDFName.of("FlateDecode"));
      document.context.assign(ref, PDFRawStream.of(object.dict, packed));
    } catch {
      // A stream we cannot decode is kept exactly as it was.
    }
  }
}

async function mergeDuplicates(document: PDFDocument, lib: PdfLib): Promise<void> {
  if (!globalThis.crypto?.subtle) return; // Only available on secure origins.
  const { PDFDict, PDFArray, PDFStream, PDFRef } = lib;
  const { context } = document;

  const bySize = new Map<number, PDFRef[]>();
  for (const [ref, object] of context.enumerateIndirectObjects()) {
    if (!(object instanceof lib.PDFRawStream) || object.contents.length < 512) continue;
    const size = object.contents.length;
    bySize.set(size, [...(bySize.get(size) ?? []), ref]);
  }

  const replacements = new Map<PDFRef, PDFRef>();
  for (const refs of bySize.values()) {
    if (refs.length < 2) continue;
    const seen = new Map<string, PDFRef>();
    for (const ref of refs) {
      const stream = context.lookup(ref) as PDFRawStream;
      const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", stream.contents as Uint8Array<ArrayBuffer>));
      const key = `${stream.dict.toString()}|${digest.join()}`;
      const original = seen.get(key);
      if (original) replacements.set(ref, original);
      else seen.set(key, ref);
    }
    await yieldToBrowser();
  }
  if (!replacements.size) return;

  const replace = (object: PDFObject): void => {
    if (object instanceof PDFStream) return replace(object.dict);
    if (object instanceof PDFDict) {
      for (const [key, value] of object.entries()) {
        const target = value instanceof PDFRef ? replacements.get(value) : undefined;
        if (target) object.set(key, target);
        else if (!(value instanceof PDFRef)) replace(value);
      }
    } else if (object instanceof PDFArray) {
      object.asArray().forEach((value, index) => {
        const target = value instanceof PDFRef ? replacements.get(value) : undefined;
        if (target) object.set(index, target);
        else if (!(value instanceof PDFRef)) replace(value);
      });
    }
  };
  for (const [, object] of context.enumerateIndirectObjects()) replace(object);
}
