import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import { ToolError } from "@/lib/errors";
import type { TaskContext } from "@/lib/use-task";
import { combine, MASK_SIZE as SIZE, type Keep, type Layers } from "./cutout-mask";
import { toTensor } from "./tiles";

const BODY_SIZE = 320;
const PEOPLE_SIZE = 416;
/** Photos of people score 0.49 or more, almost all others below 0.1. */
const PERSON = 0.45;

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** Part of a photo, stretched to a square. */
function square(source: HTMLCanvasElement, size: number, { x, y, width, height }: Box): ImageData {
  const { canvas, context } = createCanvas(size, size, true);
  context.imageSmoothingQuality = "high";
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, size, size);
  context.drawImage(source, x, y, width, height, 0, 0, size, size);
  const image = context.getImageData(0, 0, size, size);
  releaseCanvas(canvas);
  return image;
}

/** Whether there is a person in the photo. The other models also answer "yes" to vases and motorbikes. */
async function hasPerson(engine: AiEngine, source: HTMLCanvasElement, context: TaskContext): Promise<boolean> {
  const { canvas, context: draw } = createCanvas(PEOPLE_SIZE, PEOPLE_SIZE, true);
  draw.fillStyle = "rgb(114 114 114)";
  draw.fillRect(0, 0, PEOPLE_SIZE, PEOPLE_SIZE);
  const scale = PEOPLE_SIZE / Math.max(source.width, source.height);
  draw.imageSmoothingQuality = "high";
  draw.drawImage(source, 0, 0, source.width * scale, source.height * scale);
  const { data } = draw.getImageData(0, 0, PEOPLE_SIZE, PEOPLE_SIZE);
  releaseCanvas(canvas);
  const plane = PEOPLE_SIZE * PEOPLE_SIZE;
  const image = new Float32Array(plane * 3); // Blue, green, red, from 0 to 255
  for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) image[plane * c + i] = data[i * 4 + 2 - c];
  const found = await engine.call("run", { model: "people", feeds: { images: { data: image, dims: [1, 3, PEOPLE_SIZE, PEOPLE_SIZE] } }, output: "output" }, context, [image.buffer]);
  const width = found.dims[2]; // Box, certainty, then one score for each kind of thing. People come first.
  const scores = found.data as Float32Array;
  for (let i = 0; i < scores.length; i += width) if (scores[i + 4] * scores[i + 5] > PERSON) return true;
  return false;
}

/** What stands out from the rest, with fine edges. Null when nothing does. */
async function findFront(engine: AiEngine, source: HTMLCanvasElement, context: TaskContext): Promise<Float32Array | null> {
  const image = toTensor(square(source, SIZE, { x: 0, y: 0, width: source.width, height: source.height })).map((value) => value - 0.5);
  context.report("Finding the subject");
  const output = await engine.call("run", { model: "cutout", feeds: { input_image: { data: image, dims: [1, 3, SIZE, SIZE] } }, output: "output_image" }, context, [image.buffer]);
  const data = output.data as Float32Array;
  let low = Infinity;
  let high = -Infinity;
  let covered = 0;
  for (const value of data) {
    if (value < low) low = value;
    if (value > high) high = value;
    if (value > 0.5) covered++;
  }
  if (high < 0.5 || covered < SIZE * SIZE * 0.001) return null;
  // Snap nearly clear and nearly solid areas, so that no haze is left behind.
  return data.map((value) => Math.min(1, Math.max(0, ((value - low) / (high - low) - 0.06) / 0.88)));
}

/** Which pixels belong to a person, at the size of the mask. Coarse, but it knows that trousers and shoes are part of one. */
async function findBody(engine: AiEngine, source: HTMLCanvasElement, context: TaskContext): Promise<Float32Array | null> {
  const mean = [0.485, 0.456, 0.406];
  const spread = [0.229, 0.224, 0.225];
  const look = async (box: Box) => {
    const body = new Float32Array(SIZE * SIZE);
    const image = toTensor(square(source, BODY_SIZE, box));
    const plane = BODY_SIZE * BODY_SIZE;
    for (let c = 0; c < 3; c++) for (let i = 0; i < plane; i++) image[plane * c + i] = (image[plane * c + i] - mean[c]) / spread[c];
    context.report("Checking the whole body");
    const { data } = await engine.call("run", { model: "body", feeds: { "input.1": { data: image, dims: [1, 3, BODY_SIZE, BODY_SIZE] } }, output: "1959" }, context, [image.buffer]);
    // Lay it over the mask.
    const [left, top] = [(box.x / source.width) * SIZE, (box.y / source.height) * SIZE];
    const [width, height] = [(box.width / source.width) * SIZE, (box.height / source.height) * SIZE];
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(SIZE, top + height); y++) {
      const fy = Math.min(BODY_SIZE - 1, Math.max(0, ((y + 0.5 - top) / height) * BODY_SIZE - 0.5));
      const y0 = Math.floor(fy);
      const y1 = Math.min(BODY_SIZE - 1, y0 + 1);
      for (let x = Math.max(0, Math.floor(left)); x < Math.min(SIZE, left + width); x++) {
        const fx = Math.min(BODY_SIZE - 1, Math.max(0, ((x + 0.5 - left) / width) * BODY_SIZE - 0.5));
        const x0 = Math.floor(fx);
        const x1 = Math.min(BODY_SIZE - 1, x0 + 1);
        const at = (row: number, column: number) => Number(data[row * BODY_SIZE + column]);
        const upper = at(y0, x0) + (at(y0, x1) - at(y0, x0)) * (fx - x0);
        const lower = at(y1, x0) + (at(y1, x1) - at(y1, x0)) * (fx - x0);
        body[y * SIZE + x] = upper + (lower - upper) * (fy - y0);
      }
    }
    return body;
  };
  const body = await look({ x: 0, y: 0, width: source.width, height: source.height });
  let [x0, y0, x1, y1] = [SIZE, SIZE, -1, -1];
  for (let i = 0; i < body.length; i++) {
    if (body[i] <= 0.4) continue;
    const x = i % SIZE;
    const y = (i - x) / SIZE;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  if (x1 < 0) return null;
  // A second look from closer by finds more of the legs and feet.
  const [sx, sy] = [source.width / SIZE, source.height / SIZE];
  const [padX, padY] = [(x1 - x0 + 1) * 0.12 + 10, (y1 - y0 + 1) * 0.12 + 10];
  const left = Math.max(0, x0 - padX) * sx;
  const top = Math.max(0, y0 - padY) * sy;
  const closer = await look({ x: left, y: top, width: Math.min(SIZE, x1 + 1 + padX) * sx - left, height: Math.min(SIZE, y1 + 1 + padY) * sy - top });
  // Where only one of them sees a body, it takes more certainty to believe it.
  return body.map((value, i) => (Math.min(value, closer[i]) > 0.1 ? Math.max(value, closer[i]) : (value + closer[i]) / 2));
}

/** Runs the models. What is kept can then be changed without running them again. */
export async function findSubject(engine: AiEngine, source: HTMLCanvasElement, keep: Keep, context: TaskContext, known?: Layers): Promise<Layers> {
  const person = known?.person ?? (await hasPerson(engine, source, context));
  const front = known ? known.front : await findFront(engine, source, context);
  const body = known?.body ?? (person || keep === "person" ? await findBody(engine, source, context) : null);
  const layers = { person, front, body };
  if (!combine(layers, keep).some((value) => value > 0.5)) {
    throw new ToolError(keep === "person" ? "No person was found in this photo. Choose Automatic to keep whatever stands out." : "No clear main subject was found. This works best when a person, animal or object stands out from what is behind it.");
  }
  return layers;
}
