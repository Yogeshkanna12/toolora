import type { AiEngine } from "@/lib/ai/engine";
import { releaseCanvas } from "@/lib/canvas";
import type { TaskContext } from "@/lib/use-task";
import { blend, limitPixels } from "./size";
import { copyAlpha, redraw } from "./tiles";

export const DETAIL_PIXELS = { quick: 800_000, full: 4_000_000 } as const;

/**
 * Cleans noise and sharpens at the photo's own size. Large photos are worked on
 * at a smaller size and enlarged again by the same model, to keep the wait
 * reasonable. The original is mixed back in, so that nobody's face is replaced.
 */
export async function cleanPhoto(engine: AiEngine, source: HTMLCanvasElement, detail: keyof typeof DETAIL_PIXELS, strength: number, context: TaskContext): Promise<{ canvas: HTMLCanvasElement; reduced: boolean }> {
  const small = await limitPixels(source, DETAIL_PIXELS[detail]);
  const growth = source.width / small.width;
  const redrawn = await redraw(engine, "clean", small, growth <= 1.05 ? 1 : growth <= 2.05 ? 2 : 4, context);
  const canvas = blend(source, redrawn, strength);
  copyAlpha(source, canvas);
  releaseCanvas(redrawn);
  if (small !== source) releaseCanvas(small);
  return { canvas, reduced: small !== source };
}
