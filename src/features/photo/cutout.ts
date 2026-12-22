import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { toTensor } from "./tiles";

const SIZE = 1024;

/** Finds the main subject and makes everything else see-through. */
export async function removeBackground(engine: AiEngine, source: HTMLCanvasElement, context: TaskContext): Promise<HTMLCanvasElement> {
  const input = createCanvas(SIZE, SIZE, true);
  input.context.imageSmoothingQuality = "high";
  input.context.fillStyle = "#ffffff";
  input.context.fillRect(0, 0, SIZE, SIZE);
  input.context.drawImage(source, 0, 0, SIZE, SIZE);
  const image = toTensor(input.context.getImageData(0, 0, SIZE, SIZE)).map((value) => value - 0.5);
  context.report("Finding the subject");
  const { data } = await engine.call("run", { model: "cutout", feeds: { input_image: { data: image, dims: [1, 3, SIZE, SIZE] } }, output: "output_image" }, context, [image.buffer]);
  let low = Infinity;
  let high = -Infinity;
  let covered = 0;
  for (const value of data as Float32Array) {
    if (value < low) low = value;
    if (value > high) high = value;
    if (value > 0.5) covered++;
  }
  if (high < 0.5 || covered < SIZE * SIZE * 0.001) {
    throw new ToolError("No clear main subject was found. This works best when a person, animal or object stands out from what is behind it.");
  }
  const mask = new ImageData(SIZE, SIZE);
  // Snap nearly clear and nearly solid areas, so that no haze is left behind.
  for (let i = 0; i < data.length; i++) mask.data[i * 4 + 3] = 255 * Math.min(1, Math.max(0, ((Number(data[i]) - low) / (high - low) - 0.06) / 0.88));
  input.context.putImageData(mask, 0, 0);
  const { canvas, context: draw } = createCanvas(source.width, source.height, true);
  draw.drawImage(source, 0, 0);
  draw.globalCompositeOperation = "destination-in";
  draw.imageSmoothingQuality = "high";
  draw.drawImage(input.canvas, 0, 0, canvas.width, canvas.height);
  releaseCanvas(input.canvas);
  return canvas;
}
