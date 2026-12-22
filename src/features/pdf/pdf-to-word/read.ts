import type { PDFPageProxy } from "pdfjs-dist";
import { canvasToBlob, releaseCanvas } from "@/lib/canvas";
import { loadPdfjs } from "../utils/pdfjs";

/** Coordinates are in points from the top-left corner of the page. */
export interface Fragment {
  text: string;
  x: number;
  right: number;
  baseline: number;
  size: number;
  font: string;
  bold: boolean;
  italic: boolean;
  rtl: boolean;
}

export interface PageImage {
  x: number;
  y: number;
  width: number;
  height: number;
  data: Uint8Array;
  type: "png" | "jpg";
}

export interface PageContent {
  width: number;
  height: number;
  fragments: Fragment[];
  images: PageImage[];
}

type Matrix = [number, number, number, number, number, number];

const multiply = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

/** "ABCDEF+Calibri-BoldItalic" → family, bold and italic. */
export function parseFontName(name: string): { family: string; bold: boolean; italic: boolean } {
  const plain = name.replace(/^[A-Z]{6}\+/, "");
  const bold = /bold|black|heavy|semibold|demi/i.test(plain);
  const italic = /italic|oblique/i.test(plain);
  const family = plain
    .replace(/[-,_ ]*(bold|black|heavy|semi|demi|italic|oblique|regular|roman|medium|book|light|PSMT|PS|MT|ital)+(?=$|[-, ])/gi, "")
    .replace(/(MT|PSMT|PS)$/, "")
    .replace(/[-_,]+$/, "")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim();
  const known: [RegExp, string][] = [
    [/^times|^nimbusrom|^liberation ?serif|^cmr|^cmbx|^cmti/i, "Times New Roman"],
    [/^helvetica|^arial|^nimbussan|^liberation ?sans/i, "Arial"],
    [/^courier|^liberation ?mono/i, "Courier New"],
    [/^carlito/i, "Calibri"],
    [/^caladea/i, "Cambria"],
  ];
  return { family: known.find(([pattern]) => pattern.test(family))?.[1] ?? (family || "Arial"), bold, italic };
}

export async function readPage(page: PDFPageProxy): Promise<PageContent> {
  const { OPS } = await loadPdfjs();
  const viewport = page.getViewport({ scale: 1 });
  const base = viewport.transform as Matrix;
  // Building the operator list also loads the fonts, whose real names we need.
  const operators = await page.getOperatorList();
  const content = await page.getTextContent();

  const fonts = new Map<string, ReturnType<typeof parseFontName>>();
  const fontInfo = (id: string) => {
    let info = fonts.get(id);
    if (!info) {
      let name = "";
      let flags: { bold?: boolean; black?: boolean; italic?: boolean } = {};
      if (page.commonObjs.has(id)) {
        const font = page.commonObjs.get(id) as { name?: string; bold?: boolean; black?: boolean; italic?: boolean };
        name = font.name ?? "";
        flags = font;
      }
      info = parseFontName(name);
      info.bold ||= Boolean(flags.bold || flags.black);
      info.italic ||= Boolean(flags.italic);
      fonts.set(id, info);
    }
    return info;
  };

  const fragments: Fragment[] = [];
  for (const item of content.items) {
    if (!("str" in item) || !item.str.trim()) continue;
    const matrix = multiply(base, item.transform as Matrix);
    const size = Math.hypot(matrix[2], matrix[3]);
    // Rotated text, such as watermarks and sideways labels, has no place in a flowing document.
    if (!size || Math.abs(matrix[1]) > Math.abs(matrix[0]) * 0.1) continue;
    const { family, bold, italic } = fontInfo(item.fontName);
    const leading = item.str.length - item.str.trimStart().length;
    fragments.push({
      text: item.str.replace(/\s+/g, " "),
      x: matrix[4] + (leading / item.str.length) * item.width,
      right: matrix[4] + item.width,
      baseline: matrix[5],
      size,
      font: family,
      bold,
      italic,
      rtl: item.dir === "rtl",
    });
  }

  // Follow the drawing state to learn where each image lands on the page.
  const images: PageImage[] = [];
  const stack: Matrix[] = [];
  let current: Matrix = base;
  for (let i = 0; i < operators.fnArray.length; i++) {
    const operation = operators.fnArray[i];
    const parameters = operators.argsArray[i];
    if (operation === OPS.save) stack.push(current);
    else if (operation === OPS.restore) current = stack.pop() ?? base;
    else if (operation === OPS.transform) current = multiply(current, [...parameters] as Matrix);
    else if (operation === OPS.paintFormXObjectBegin) {
      stack.push(current);
      if (parameters[0]) current = multiply(current, [...parameters[0]] as Matrix);
    } else if (operation === OPS.paintFormXObjectEnd) current = stack.pop() ?? base;
    else if (operation === OPS.paintImageXObject || operation === OPS.paintInlineImageXObject) {
      const width = Math.hypot(current[0], current[1]);
      const height = Math.hypot(current[2], current[3]);
      if (width < 8 || height < 8) continue; // Rules, bullets and spacer pixels.
      const source = operation === OPS.paintImageXObject ? await resolveImage(page, parameters[0]) : parameters[0];
      const encoded = await encode(source).catch(() => null);
      if (!encoded) continue;
      const corners = [[0, 0], [1, 0], [0, 1], [1, 1]].map(([u, v]) => [current[0] * u + current[2] * v + current[4], current[1] * u + current[3] * v + current[5]]);
      images.push({
        x: Math.min(...corners.map((corner) => corner[0])),
        y: Math.min(...corners.map((corner) => corner[1])),
        width,
        height,
        ...encoded,
      });
    }
  }
  page.cleanup();
  return { width: viewport.width, height: viewport.height, fragments, images };
}

interface DecodedImage {
  width: number;
  height: number;
  bitmap?: ImageBitmap;
  data?: Uint8Array | Uint8ClampedArray;
  kind?: number;
}

function resolveImage(page: PDFPageProxy, id: string): Promise<DecodedImage | null> {
  const store = id.startsWith("g_") ? page.commonObjs : page.objs;
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), 10_000);
    store.get(id, (value: DecodedImage | null) => {
      clearTimeout(timer);
      resolve(value);
    });
  });
}

async function encode(image: DecodedImage | null): Promise<{ data: Uint8Array; type: "png" | "jpg" } | null> {
  if (!image) return null;
  const { width, height } = image;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently: true })!;
  if (image.bitmap) context.drawImage(image.bitmap, 0, 0);
  else if (image.data) {
    const pixels = context.createImageData(width, height);
    if (image.kind === 3) pixels.data.set(image.data.subarray(0, pixels.data.length));
    else if (image.kind === 2) {
      for (let from = 0, to = 0; to < pixels.data.length; from += 3, to += 4) {
        pixels.data.set([image.data[from], image.data[from + 1], image.data[from + 2], 255], to);
      }
    } else {
      const rowBytes = (width + 7) >> 3;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          const value = (image.data[y * rowBytes + (x >> 3)] >> (7 - (x & 7))) & 1 ? 255 : 0;
          pixels.data.set([value, value, value, 255], (y * width + x) * 4);
        }
      }
    }
    context.putImageData(pixels, 0, 0);
  } else return null;

  const { data } = context.getImageData(0, 0, width, height);
  let transparent = false;
  for (let i = 3; i < data.length && !transparent; i += 4) transparent = data[i] < 250;
  // Photos stay compact as JPG; transparency and small graphics need PNG.
  const type = transparent || width * height < 40_000 ? "png" : "jpg";
  const blob = await canvasToBlob(canvas, type === "png" ? "image/png" : "image/jpeg", 0.9);
  releaseCanvas(canvas);
  return { data: new Uint8Array(await blob.arrayBuffer()), type };
}
