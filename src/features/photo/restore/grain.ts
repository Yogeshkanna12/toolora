import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas } from "@/lib/canvas";
import { throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { minutes } from "../tiles";
import { mirror, pieceStarts } from "./pieces";

const SIZE = 256;
const EDGE = 12;

/** A copy without grain, noise and compression blocks. The time left is measured, not guessed. */
export async function removeGrain(engine: AiEngine, source: HTMLCanvasElement, context: TaskContext): Promise<HTMLCanvasElement> {
  const { width, height } = source;
  const from = source.getContext("2d")!;
  const { canvas, context: to } = createCanvas(width, height, true);
  const across = pieceStarts(width, SIZE, EDGE);
  const pieces = pieceStarts(height, SIZE, EDGE).flatMap((y) => across.map((x) => ({ x, y })));
  const total = pieces.length;
  const plane = SIZE * SIZE;
  let started = 0;
  for (const [index, { x, y }] of pieces.entries()) {
    throwIfAborted(context.signal);
    const [wide, tall] = [Math.min(SIZE, width), Math.min(SIZE, height)];
    const { data } = from.getImageData(x, y, wide, tall);
    const image = new Float32Array(plane * 3);
    for (let py = 0; py < SIZE; py++) {
      for (let px = 0; px < SIZE; px++) {
        const at = (mirror(py, tall) * wide + mirror(px, wide)) * 4;
        for (let c = 0; c < 3; c++) image[plane * c + py * SIZE + px] = data[at + c] / 255;
      }
    }
    if (!index) context.report("Reducing grain", 0);
    const output = await engine.call("run", { model: "grain", feeds: { image: { data: image, dims: [1, 3, SIZE, SIZE] } }, output: "output" }, context, [image.buffer]);
    // The outer edge of each piece is left to its neighbour, which sees more around it.
    const [left, top] = [x ? EDGE : 0, y ? EDGE : 0];
    const tile = new ImageData(wide - left, tall - top);
    for (let py = top; py < tall; py++) {
      for (let px = left; px < wide; px++) {
        const at = ((py - top) * (wide - left) + px - left) * 4;
        for (let c = 0; c < 3; c++) tile.data[at + c] = Number(output.data[plane * c + py * SIZE + px]) * 255 + 0.5;
        tile.data[at + 3] = 255;
      }
    }
    to.putImageData(tile, x + left, y + top);
    // The first piece includes starting the model, so time is counted from the second.
    if (!index) started = performance.now();
    const remaining = index ? ((performance.now() - started) / index / 1000) * (total - index - 1) : 0;
    context.report(remaining > 8 ? `Reducing grain, about ${minutes(remaining)} left` : "Reducing grain", (index + 1) / total);
  }
  return canvas;
}
