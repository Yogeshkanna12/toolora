import { createCanvas, releaseCanvas } from "@/lib/canvas";
import { refineMask, subjectColours, type Refinement } from "./cutout-mask";

export interface Outline {
  /** Opacity of the subject, as a picture. */
  mask: HTMLCanvasElement;
  /** Colours to use along the outline. */
  colours: HTMLCanvasElement;
}

/** Works out the outline at the size of `view`, a copy of the photo. Feathering is given in pixels of that copy. */
export function drawOutline(view: HTMLCanvasElement, mask: Float32Array, touch: HTMLCanvasElement, refinement: Refinement): Outline {
  const { width, height } = view;
  const marks = touch.getContext("2d")!.getImageData(0, 0, width, height).data;
  const alpha = refineMask(mask, width, height, refinement, marks);
  const pixels = view.getContext("2d")!.getImageData(0, 0, width, height).data;
  const outline = { mask: createCanvas(width, height, true), colours: createCanvas(width, height, true) };
  const image = new ImageData(width, height);
  for (let i = 0; i < alpha.length; i++) image.data[i * 4 + 3] = alpha[i];
  outline.mask.context.putImageData(image, 0, 0);
  outline.colours.context.putImageData(new ImageData(subjectColours(pixels, alpha, width, height), width, height), 0, 0);
  return { mask: outline.mask.canvas, colours: outline.colours.canvas };
}

export function releaseOutline(outline: Outline): void {
  releaseCanvas(outline.mask);
  releaseCanvas(outline.colours);
}

/** Cuts the subject out at the size of `source`. Inside the outline, every pixel keeps its exact colour. */
export function cutOut(source: HTMLCanvasElement, outline: Outline, clean: number, target?: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height } = source;
  const canvas = target ?? createCanvas(width, height, true).canvas;
  const to = canvas.getContext("2d")!;
  const from = source.getContext("2d")!;
  const rows = Math.min(height, 256);
  const mask = createCanvas(width, rows, true);
  const colours = createCanvas(width, rows, true);
  // In strips, so that a very large photo does not need several times its own memory.
  for (let y = 0; y < height; y += rows) {
    const strip = Math.min(rows, height - y);
    const scale = outline.mask.height / height;
    for (const [part, layer] of [[mask, outline.mask], [colours, outline.colours]] as const) {
      part.context.clearRect(0, 0, width, rows);
      part.context.imageSmoothingQuality = "high";
      if (scale === 1) part.context.drawImage(layer, 0, -y);
      else part.context.drawImage(layer, 0, -y, width, height);
    }
    const pixels = from.getImageData(0, y, width, strip);
    const alpha = mask.context.getImageData(0, 0, width, strip).data;
    const near = colours.context.getImageData(0, 0, width, strip).data;
    for (let i = 0; i < pixels.data.length; i += 4) {
      const opacity = alpha[i + 3];
      if (opacity > 0 && opacity < 250 && near[i + 3] > 200) {
        const share = clean * (1 - opacity / 255);
        for (let c = 0; c < 3; c++) pixels.data[i + c] += (near[i + c] - pixels.data[i + c]) * share;
      }
      pixels.data[i + 3] = (pixels.data[i + 3] * opacity) / 255;
    }
    to.putImageData(pixels, 0, y);
  }
  releaseCanvas(mask.canvas);
  releaseCanvas(colours.canvas);
  return canvas;
}
