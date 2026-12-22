import { throwIfAborted, ToolError, yieldToBrowser } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import type { PageSize } from "../types";
import { readJpegInfo } from "../utils/jpeg";
import { loadPdfLib, savePdf } from "../utils/pdf-lib";

export type PageFormat = "a4" | "letter" | "fit";
export type PageOrientation = "auto" | "portrait" | "landscape";

export interface JpgToPdfOptions {
  format: PageFormat;
  orientation: PageOrientation;
  marginMm: number;
}

const FORMATS: Record<Exclude<PageFormat, "fit">, PageSize> = {
  a4: { width: 595.28, height: 841.89 },
  letter: { width: 612, height: 792 },
};
const POINTS_PER_MM = 72 / 25.4;
const POINTS_PER_PIXEL = 72 / 96;
/** The PDF specification's largest page side. */
const MAX_PAGE_SIDE = 14_400;

interface Layout {
  page: PageSize;
  box: { x: number; y: number; width: number; height: number };
}

/** Works out the page size and where the (already upright) image sits on it. */
export function layoutImage(image: PageSize, options: JpgToPdfOptions): Layout {
  const margin = options.marginMm * POINTS_PER_MM;
  if (options.format === "fit") {
    const scale = Math.min(
      POINTS_PER_PIXEL,
      (MAX_PAGE_SIDE - 2 * margin) / Math.max(image.width, image.height),
    );
    const width = image.width * scale;
    const height = image.height * scale;
    return { page: { width: width + 2 * margin, height: height + 2 * margin }, box: { x: margin, y: margin, width, height } };
  }
  const sheet = FORMATS[options.format];
  const landscape = options.orientation === "landscape" || (options.orientation === "auto" && image.width > image.height);
  const page = landscape ? { width: sheet.height, height: sheet.width } : sheet;
  const scale = Math.min((page.width - 2 * margin) / image.width, (page.height - 2 * margin) / image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  return { page, box: { x: (page.width - width) / 2, y: (page.height - height) / 2, width, height } };
}

/** Places the stored image so that it appears upright, whatever its EXIF orientation. */
export function orientationMatrix(
  orientation: number,
  { x, y, width: w, height: h }: Layout["box"],
): [number, number, number, number, number, number] {
  switch (orientation) {
    case 2: return [-w, 0, 0, h, x + w, y];
    case 3: return [-w, 0, 0, -h, x + w, y + h];
    case 4: return [w, 0, 0, -h, x, y + h];
    case 5: return [0, -h, -w, 0, x + w, y + h];
    case 6: return [0, -h, w, 0, x, y + h];
    case 7: return [0, h, w, 0, x, y];
    case 8: return [0, h, -w, 0, x + w, y];
    default: return [w, 0, 0, h, x, y];
  }
}

export async function jpgToPdf(files: File[], options: JpgToPdfOptions, { report, signal }: TaskContext): Promise<Blob> {
  const { PDFDocument, concatTransformationMatrix, drawObject, popGraphicsState, pushGraphicsState } = await loadPdfLib();
  const document = await PDFDocument.create();
  for (const [index, file] of files.entries()) {
    throwIfAborted(signal);
    report(`Adding image ${index + 1} of ${files.length}`, index / files.length);
    const bytes = new Uint8Array(await file.arrayBuffer());
    const info = readJpegInfo(bytes);
    if (!info) throw new ToolError(`“${file.name}” is damaged and could not be read. Remove it and try again.`);
    // The original bytes go in untouched, so there is no quality loss.
    const image = await document.embedJpg(bytes);
    const turned = info.orientation >= 5;
    const upright = turned ? { width: info.height, height: info.width } : { width: info.width, height: info.height };
    const { page: size, box } = layoutImage(upright, options);
    const page = document.addPage([size.width, size.height]);
    const name = page.node.newXObject("Image", image.ref);
    page.pushOperators(
      pushGraphicsState(),
      concatTransformationMatrix(...orientationMatrix(info.orientation, box)),
      drawObject(name),
      popGraphicsState(),
    );
    await image.embed();
    await yieldToBrowser();
  }
  throwIfAborted(signal);
  report("Writing the PDF");
  return savePdf(document);
}
