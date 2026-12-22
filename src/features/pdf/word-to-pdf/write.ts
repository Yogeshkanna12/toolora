import type { PDFDocument, PDFFont, PDFImage, PDFPage } from "pdf-lib";
import { canvasToBlob, releaseCanvas } from "../utils/pdfjs";
import { loadPdfLib } from "../utils/pdf-lib";
import type { Colour, Item } from "./extract";
import { withPaddedSubsets, type Face } from "./fonts";

const POINTS = 72 / 96;
/** Pixels per CSS pixel for text that has to be drawn as an image: about 380 DPI. */
const GLYPH_SCALE = 4;
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

export interface DrawArea {
  /** Added to an item's position to get its place on the page, in pixels. */
  offsetX: number;
  offsetY: number;
  /** Visible vertical range in item coordinates. */
  from: number;
  to: number;
}

/** Writes extracted items to PDF pages as vector text, shapes and images. */
export class PageWriter {
  private readonly fonts = new Map<string, Promise<PDFFont>>();
  private readonly images = new Map<string, Promise<PDFImage>>();
  rasterised = 0;

  private constructor(
    private readonly document: PDFDocument,
    private readonly lib: Awaited<ReturnType<typeof loadPdfLib>>,
    private readonly faces: Map<string, Face>,
  ) {}

  static async create(document: PDFDocument, faces: Map<string, Face>): Promise<PageWriter> {
    const [lib, { default: fontkit }] = await Promise.all([loadPdfLib(), import("@pdf-lib/fontkit")]);
    document.registerFontkit(withPaddedSubsets(fontkit));
    return new PageWriter(document, lib, faces);
  }

  async draw(page: PDFPage, items: Item[], area: DrawArea): Promise<void> {
    const { rgb, degrees, setCharacterSpacing, PDFString } = this.lib;
    const pageHeight = page.getHeight();
    const colour = ({ r, g, b }: Colour) => rgb(Math.min(r, 1), Math.min(g, 1), Math.min(b, 1));
    const toX = (x: number) => (x + area.offsetX) * POINTS;
    const toY = (y: number) => pageHeight - (y + area.offsetY) * POINTS;

    for (const item of items) {
      if (item.kind === "text" || item.kind === "glyphs") {
        const middle = (item.top + item.bottom) / 2;
        if (middle < area.from || middle >= area.to) continue;
        if (item.kind === "text") {
          const font = await this.font(item.face);
          if (item.spacing) page.pushOperators(setCharacterSpacing(item.spacing * POINTS));
          page.drawText(item.text, { x: toX(item.x), y: toY(item.baseline), size: item.size * POINTS, font, color: colour(item.colour), opacity: item.colour.a < 1 ? item.colour.a : undefined });
          if (item.spacing) page.pushOperators(setCharacterSpacing(0));
        } else {
          const image = await this.glyphs(item);
          const above = item.size * 1.3;
          page.drawImage(image, { x: toX(item.x), y: toY(item.baseline - above + item.size * 1.8), width: item.width * POINTS, height: item.size * 1.8 * POINTS });
          this.rasterised += 1;
        }
        continue;
      }

      // Boxes may cross a page break, so clip them to the visible range.
      const top = Math.max(item.y, area.from);
      const bottom = Math.min(item.y + item.height, area.to);
      if (bottom <= top) continue;
      if (item.kind === "rect") {
        page.drawRectangle({ x: toX(item.x), y: toY(bottom), width: item.width * POINTS, height: (bottom - top) * POINTS, color: colour(item.colour), opacity: item.colour.a < 1 ? item.colour.a : undefined });
      } else if (item.kind === "link") {
        const annotation = this.document.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [toX(item.x), toY(bottom), toX(item.x + item.width), toY(top)],
          Border: [0, 0, 0],
          A: { Type: "Action", S: "URI", URI: PDFString.of(encodeURI(decodeSafely(item.url)).replace(/[()\\]/g, encodeURIComponent)) },
        });
        page.node.addAnnot(this.document.context.register(annotation));
      } else {
        // Kept whole by pagination; only an image taller than a page reaches past the edge.
        if (item.y < area.from - 1 && item.y + item.height < area.to) continue;
        const image = await this.picture(item);
        const angle = (item.rotation * Math.PI) / 180;
        const width = item.width * POINTS;
        const height = item.height * POINTS;
        // pdf-lib turns around the bottom-left corner, Word around the centre.
        const cx = toX(item.x + item.width / 2);
        const cy = toY(item.y + item.height / 2);
        const x = cx - (width / 2) * Math.cos(-angle) + (height / 2) * Math.sin(-angle);
        const y = cy - (width / 2) * Math.sin(-angle) - (height / 2) * Math.cos(-angle);
        page.drawImage(image, { x, y, width, height, rotate: degrees(-item.rotation) });
      }
    }
  }

  private font(key: string): Promise<PDFFont> {
    let font = this.fonts.get(key);
    if (!font) {
      // Kerning and ligatures are off in the layout as well, so widths agree.
      font = this.document.embedFont(this.faces.get(key)!.bytes, { subset: true, features: { liga: false, kern: false, clig: false } });
      this.fonts.set(key, font);
    }
    return font;
  }

  private picture(item: Extract<Item, { kind: "image" }>): Promise<PDFImage> {
    const { source, crop } = item;
    const key = `${source.src}|${crop.x},${crop.y},${crop.width},${crop.height}`;
    let image = this.images.get(key);
    if (!image) {
      image = this.embedPicture(source, crop);
      this.images.set(key, image);
    }
    return image;
  }

  private async embedPicture(source: HTMLImageElement, crop: { x: number; y: number; width: number; height: number }): Promise<PDFImage> {
    const isWhole = crop.width === 1 && crop.height === 1;
    if (isWhole && source.src.startsWith("data:")) {
      const bytes = new Uint8Array(await (await fetch(source.src)).arrayBuffer());
      try {
        if (bytes[0] === 0xff && bytes[1] === 0xd8) return await this.document.embedJpg(bytes);
        if (bytes[0] === 0x89 && bytes[1] === 0x50) return await this.document.embedPng(bytes);
      } catch {
        // An unusual variant: fall through and let the browser re-encode it.
      }
    }
    const canvas = document.createElement("canvas");
    // Vector sources may have a tiny natural size, so give them some resolution.
    const vector = source.src.startsWith("data:image/svg") ? Math.max(1, 1600 / Math.max(source.naturalWidth, source.naturalHeight)) : 1;
    canvas.width = Math.max(1, Math.round(source.naturalWidth * crop.width * vector));
    canvas.height = Math.max(1, Math.round(source.naturalHeight * crop.height * vector));
    canvas.getContext("2d")!.drawImage(
      source,
      source.naturalWidth * crop.x, source.naturalHeight * crop.y, source.naturalWidth * crop.width, source.naturalHeight * crop.height,
      0, 0, canvas.width, canvas.height,
    );
    return this.embedCanvas(canvas);
  }

  /** Draws text in a script our fonts lack, using whatever the visitor's system has. */
  private glyphs(item: Extract<Item, { kind: "glyphs" }>): Promise<PDFImage> {
    const { r, g, b } = item.colour;
    const css = `rgb(${r * 255} ${g * 255} ${b * 255})`;
    const key = `glyphs|${item.text}|${item.size}|${item.bold}|${item.italic}|${css}|${item.width}`;
    let image = this.images.get(key);
    if (!image) {
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.ceil(item.width * GLYPH_SCALE));
      canvas.height = Math.max(1, Math.ceil(item.size * 1.8 * GLYPH_SCALE));
      const context = canvas.getContext("2d")!;
      const rtl = RIGHT_TO_LEFT.test(item.text);
      context.direction = rtl ? "rtl" : "ltr";
      context.textAlign = "left";
      context.font = `${item.italic ? "italic " : ""}${item.bold ? "700 " : ""}${item.size * GLYPH_SCALE}px sans-serif`;
      context.fillStyle = css;
      const natural = context.measureText(item.text).width || 1;
      context.scale(canvas.width / natural, 1);
      context.fillText(item.text, 0, item.size * 1.3 * GLYPH_SCALE);
      image = this.embedCanvas(canvas);
      this.images.set(key, image);
    }
    return image;
  }

  private async embedCanvas(canvas: HTMLCanvasElement): Promise<PDFImage> {
    const blob = await canvasToBlob(canvas, "image/png");
    releaseCanvas(canvas);
    return this.document.embedPng(await blob.arrayBuffer());
  }
}

function decodeSafely(url: string): string {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
}
