import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import { throwIfAborted } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { toTensor } from "./tiles";

const SIZE = 512;

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Separate painted areas, as boxes. Areas closer than `gap` are treated as one. */
export function findAreas(mask: Uint8Array, width: number, height: number, gap: number): Box[] {
  const seen = new Uint8Array(mask.length);
  let boxes: Box[] = [];
  const queue: number[] = [];
  for (let start = 0; start < mask.length; start++) {
    if (!mask[start] || seen[start]) continue;
    let [x0, y0, x1, y1] = [width, height, 0, 0];
    seen[start] = 1;
    queue.push(start);
    while (queue.length) {
      const at = queue.pop()!;
      const x = at % width;
      const y = (at - x) / width;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const next = ny * width + nx;
        if (nx >= 0 && ny >= 0 && nx < width && ny < height && mask[next] && !seen[next]) {
          seen[next] = 1;
          queue.push(next);
        }
      }
    }
    boxes.push({ x: x0, y: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 });
  }
  for (let merged = true; merged; ) {
    merged = false;
    const next: Box[] = [];
    for (const box of boxes) {
      const near = next.find((other) => box.x < other.x + other.width + gap && other.x < box.x + box.width + gap && box.y < other.y + other.height + gap && other.y < box.y + box.height + gap);
      if (!near) {
        next.push({ ...box });
        continue;
      }
      const right = Math.max(near.x + near.width, box.x + box.width);
      const bottom = Math.max(near.y + near.height, box.y + box.height);
      near.x = Math.min(near.x, box.x);
      near.y = Math.min(near.y, box.y);
      near.width = right - near.x;
      near.height = bottom - near.y;
      merged = true;
    }
    boxes = next;
  }
  return boxes;
}

/** Fills the painted part of one square, using what surrounds it. */
async function fillSquare(engine: AiEngine, canvas: HTMLCanvasElement, mask: HTMLCanvasElement, box: Box, context: TaskContext) {
  const target = canvas.getContext("2d")!;
  const crop = createCanvas(SIZE, SIZE, true);
  const hole = createCanvas(SIZE, SIZE, true);
  crop.context.imageSmoothingQuality = "high";
  crop.context.drawImage(canvas, box.x, box.y, box.width, box.height, 0, 0, SIZE, SIZE);
  hole.context.drawImage(mask, box.x, box.y, box.width, box.height, 0, 0, SIZE, SIZE);
  const colours = toTensor(crop.context.getImageData(0, 0, SIZE, SIZE));
  const holes = hole.context.getImageData(0, 0, SIZE, SIZE);
  const plane = SIZE * SIZE;
  const input = new Float32Array(plane * 4);
  for (let i = 0; i < plane; i++) {
    const keep = holes.data[i * 4 + 3] > 8 ? 0 : 1;
    input[i] = keep - 0.5;
    for (let c = 0; c < 3; c++) input[plane * (c + 1) + i] = (colours[plane * c + i] * 2 - 1) * keep;
  }
  const { data } = await engine.call("run", { model: "eraser", feeds: { input: { data: input, dims: [1, 4, SIZE, SIZE] } }, output: "output" }, context, [input.buffer]);
  const filled = new ImageData(SIZE, SIZE);
  for (let i = 0; i < plane; i++) {
    for (let c = 0; c < 3; c++) filled.data[i * 4 + c] = (Number(data[plane * c + i]) + 1) * 127.5;
    filled.data[i * 4 + 3] = 255;
  }
  crop.context.putImageData(filled, 0, 0);
  // Only painted pixels change. A soft edge hides the seam.
  const patch = createCanvas(box.width, box.height, true);
  patch.context.imageSmoothingQuality = "high";
  patch.context.drawImage(crop.canvas, 0, 0, box.width, box.height);
  patch.context.globalCompositeOperation = "destination-in";
  patch.context.filter = `blur(${Math.max(1, Math.round(box.width / SIZE))}px)`;
  patch.context.drawImage(mask, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
  target.drawImage(patch.canvas, box.x, box.y);
  for (const item of [crop, hole, patch]) releaseCanvas(item.canvas);
}

/** A copy of the picture with the painted areas reconstructed. `mask` has the same size, and is solid where painted. */
export async function fillMask(engine: AiEngine, source: HTMLCanvasElement, mask: HTMLCanvasElement, label: string, context: TaskContext): Promise<HTMLCanvasElement> {
  const { width, height } = source;
  const { canvas, context: draw } = createCanvas(width, height, true);
  draw.drawImage(source, 0, 0);

  // Look for painted areas on a small copy, which is quick.
  const shrink = Math.min(1, 1024 / Math.max(width, height));
  const small = createCanvas(Math.max(1, Math.round(width * shrink)), Math.max(1, Math.round(height * shrink)), true);
  small.context.drawImage(mask, 0, 0, small.canvas.width, small.canvas.height);
  const { data } = small.context.getImageData(0, 0, small.canvas.width, small.canvas.height);
  const painted = new Uint8Array(data.length / 4);
  for (let i = 0; i < painted.length; i++) painted[i] = data[i * 4 + 3] > 8 ? 1 : 0;
  const square = Math.min(SIZE, width, height);
  const work: Box[] = [];
  for (const area of findAreas(painted, small.canvas.width, small.canvas.height, 24)) {
    const box = { x: area.x / shrink, y: area.y / shrink, width: area.width / shrink, height: area.height / shrink };
    const share = painted.reduce((sum, value) => sum + value, 0) / painted.length;
    const long = Math.max(box.width, box.height);
    if (long > square * 0.6 && share < 0.12) {
      // Long thin damage: go along it at full detail.
      const step = square * 0.6;
      for (let y = box.y; y < box.y + box.height; y += step) {
        for (let x = box.x; x < box.x + box.width; x += step) work.push({ x: x - square * 0.2, y: y - square * 0.2, width: square, height: square });
      }
    } else {
      // An object: include twice its size around it, so that there is something to copy from.
      const side = Math.max(square, long * 2.2);
      work.push({ x: box.x + box.width / 2 - side / 2, y: box.y + box.height / 2 - side / 2, width: side, height: side });
    }
  }
  const maskContext = mask.getContext("2d")!;
  const pieces = work
    .map((box) => {
      const w = Math.round(Math.min(box.width, width));
      const h = Math.round(Math.min(box.height, height));
      return { x: Math.round(Math.min(Math.max(0, box.x), width - w)), y: Math.round(Math.min(Math.max(0, box.y), height - h)), width: w, height: h };
    })
    .filter((box) => maskContext.getImageData(box.x, box.y, box.width, box.height).data.some((value, i) => i % 4 === 3 && value > 8));
  for (const [index, box] of pieces.entries()) {
    throwIfAborted(context.signal);
    await fillSquare(engine, canvas, mask, box, context);
    context.report(label, (index + 1) / pieces.length);
  }
  releaseCanvas(small.canvas);
  return canvas;
}
