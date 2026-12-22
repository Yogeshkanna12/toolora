import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import { throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { copyCanvas, limitPixels } from "../size";
import { mirror, pieceStarts } from "./pieces";

const SIZE = 512;
/** Each piece keeps its middle, and looks at this much around it. */
const EDGE = 64;
/** Very large scans are repaired at this size. Only the damage itself is replaced, so the rest keeps its full detail. */
const PIXELS = 1_000_000;

/** A copy of the photo with the marked parts rebuilt from everything around them. `marks` is solid where painted, at any size. */
export async function repairDamage(engine: AiEngine, source: HTMLCanvasElement, marks: HTMLCanvasElement, context: TaskContext): Promise<HTMLCanvasElement> {
  const limited = await limitPixels(source, PIXELS);
  const work = limited === source ? copyCanvas(source) : limited;
  const { width, height } = work;
  const draw = work.getContext("2d")!;
  const small = copyCanvas(marks, width, height);
  const painted = small.getContext("2d")!.getImageData(0, 0, width, height).data;
  const hole = new Uint8Array(width * height);
  for (let i = 0; i < hole.length; i++) hole[i] = painted[i * 4 + 3] > 40 ? 1 : 0;
  releaseCanvas(small);

  const pieces: { x: number; y: number }[] = [];
  const left = hole.slice();
  for (const y of pieceStarts(height, SIZE, EDGE)) {
    for (const x of pieceStarts(width, SIZE, EDGE)) {
      // Leave out pieces whose damage lies at their edge only: a neighbour sees it better.
      let own = false;
      const [x0, x1] = [x ? x + EDGE : 0, x + SIZE < width ? x + SIZE - EDGE : width];
      const [y0, y1] = [y ? y + EDGE : 0, y + SIZE < height ? y + SIZE - EDGE : height];
      for (let py = y0; py < y1; py++) {
        for (let px = x0; px < x1; px++) {
          if (!left[py * width + px]) continue;
          own = true;
          left[py * width + px] = 0;
        }
      }
      if (own) pieces.push({ x, y });
    }
  }

  for (const [index, { x, y }] of pieces.entries()) {
    throwIfAborted(context.signal);
    const [wide, tall] = [Math.min(SIZE, width), Math.min(SIZE, height)];
    const image = draw.getImageData(x, y, wide, tall);
    const plane = SIZE * SIZE;
    const colours = new Float32Array(plane * 3);
    const holes = new Float32Array(plane);
    for (let py = 0; py < SIZE; py++) {
      const row = mirror(py, tall);
      for (let px = 0; px < SIZE; px++) {
        const column = mirror(px, wide);
        for (let c = 0; c < 3; c++) colours[plane * c + py * SIZE + px] = image.data[(row * wide + column) * 4 + c] / 255;
        holes[py * SIZE + px] = hole[(y + row) * width + x + column];
      }
    }
    if (index === 0) context.report("Repairing damage", 0);
    const { data } = await engine.call("run", { model: "repair", feeds: { image: { data: colours, dims: [1, 3, SIZE, SIZE] }, hole: { data: holes, dims: [1, 1, SIZE, SIZE] } }, output: "output" }, context, [colours.buffer, holes.buffer]);
    for (let py = 0; py < tall; py++) {
      for (let px = 0; px < wide; px++) {
        const at = (y + py) * width + x + px;
        if (!hole[at]) continue;
        const middle = (px >= EDGE || !x) && (px < wide - EDGE || x + wide === width) && (py >= EDGE || !y) && (py < tall - EDGE || y + tall === height);
        for (let c = 0; c < 3; c++) image.data[(py * wide + px) * 4 + c] = Number(data[plane * c + py * SIZE + px]) * 255 + 0.5;
        // From here on the next piece can look at what was rebuilt.
        if (middle) hole[at] = 0;
      }
    }
    draw.putImageData(image, x, y);
    context.report("Repairing damage", (index + 1) / pieces.length);
  }

  // Only marked pixels change. A soft edge hides the seam.
  const result = copyCanvas(source);
  const patch = createCanvas(source.width, source.height, true);
  patch.context.imageSmoothingQuality = "high";
  patch.context.filter = `blur(${Math.max(0.7, source.width / 1200)}px)`;
  patch.context.drawImage(marks, 0, 0, source.width, source.height);
  patch.context.filter = "none";
  // Twice, so that the soft edge lies outside the damage rather than over it.
  patch.context.drawImage(marks, 0, 0, source.width, source.height);
  patch.context.globalCompositeOperation = "source-in";
  patch.context.drawImage(work, 0, 0, source.width, source.height);
  const to = result.getContext("2d")!;
  to.globalCompositeOperation = "source-atop";
  to.drawImage(patch.canvas, 0, 0);
  releaseCanvas(patch.canvas);
  releaseCanvas(work);
  return result;
}
