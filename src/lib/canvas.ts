import { MESSAGES, ToolError } from "./errors";

export type ImageMime = "image/jpeg" | "image/png" | "image/webp";

/** Browsers without an encoder for `type` answer with a PNG, so check `blob.type` when it matters. */
export function canvasToBlob(canvas: HTMLCanvasElement, type: ImageMime, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new ToolError(MESSAGES.memory))), type, quality);
  });
}

/** iOS keeps canvas memory until the canvas is resized to nothing. */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

/**
 * Creates a canvas and proves that it works. Past their size limit, browsers
 * hand out a canvas that silently stays blank instead of reporting an error.
 * Set `willReadFrequently` when pixels are read back many times.
 */
export function createCanvas(width: number, height: number, willReadFrequently = false) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d", { willReadFrequently });
  if (context) {
    context.fillRect(width - 1, height - 1, 1, 1);
    if (context.getImageData(width - 1, height - 1, 1, 1).data[3] === 255) {
      context.clearRect(width - 1, height - 1, 1, 1);
      return { canvas, context };
    }
  }
  releaseCanvas(canvas);
  throw new ToolError(`At ${width} × ${height} pixels, this image is too large for your browser to work on.`);
}
