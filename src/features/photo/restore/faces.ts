import type { AiEngine } from "@/lib/ai/engine";
import { createCanvas, releaseCanvas } from "@/lib/canvas";
import type { TaskContext } from "@/lib/use-task";

/** Places are shares of the picture's width and height. A radius is a share of its height. */
export interface Face {
  x: number;
  y: number;
  width: number;
  height: number;
  /** Both eyes and the mouth. */
  features: { x: number; y: number; radius: number }[];
}

const SIZE = 640;
const CERTAIN = 0.6;
/** Numbers the model gives for each place it looks at. */
const VALUES = 16;

/** Finds faces so that they can be treated with care. It does not know, or try to know, whose they are. */
export async function findFaces(engine: AiEngine, view: HTMLCanvasElement, context: TaskContext): Promise<Face[]> {
  const { canvas, context: draw } = createCanvas(SIZE, SIZE, true);
  const scale = SIZE / Math.max(view.width, view.height);
  draw.fillStyle = "#000000";
  draw.fillRect(0, 0, SIZE, SIZE);
  draw.imageSmoothingQuality = "high";
  draw.drawImage(view, 0, 0, view.width * scale, view.height * scale);
  const { data } = draw.getImageData(0, 0, SIZE, SIZE);
  releaseCanvas(canvas);
  const plane = SIZE * SIZE;
  const image = new Float32Array(plane * 3); // Blue, green, red, from 0 to 255
  for (let i = 0; i < plane; i++) for (let c = 0; c < 3; c++) image[plane * c + i] = data[i * 4 + 2 - c];
  const { data: values } = await engine.call("run", { model: "faces", feeds: { input: { data: image, dims: [1, 3, SIZE, SIZE] } }, output: "found" }, context, [image.buffer]);

  const found: { box: number[]; score: number; points: number[] }[] = [];
  let at = 0;
  for (const step of [8, 16, 32]) {
    const cells = SIZE / step;
    for (let cell = 0; cell < cells * cells; cell++, at += VALUES) {
      // Two scores, a box, and five points: the eyes, the nose and the corners of the mouth.
      const [kind, thing, x, y, w, h, ...points] = (values as Float32Array).subarray(at, at + VALUES);
      const score = Math.sqrt(Math.max(0, kind) * Math.max(0, thing));
      if (score < CERTAIN) continue;
      const [column, row] = [cell % cells, Math.floor(cell / cells)];
      const [width, height] = [Math.exp(w) * step, Math.exp(h) * step];
      found.push({ score, box: [(column + x) * step - width / 2, (row + y) * step - height / 2, width, height], points: points.map((value, k) => (value + (k % 2 ? row : column)) * step) });
    }
  }
  found.sort((a, b) => b.score - a.score);
  const kept: typeof found = [];
  for (const face of found) {
    const [x, y, w, h] = face.box;
    const again = kept.some(({ box: [ox, oy, ow, oh] }) => {
      const shared = Math.max(0, Math.min(x + w, ox + ow) - Math.max(x, ox)) * Math.max(0, Math.min(y + h, oy + oh) - Math.max(y, oy));
      return shared > 0.3 * Math.min(w * h, ow * oh);
    });
    if (!again) kept.push(face);
  }
  const [wide, tall] = [view.width * scale, view.height * scale];
  return kept.map(({ box: [x, y, w, h], points }) => {
    const mouth = [(points[6] + points[8]) / 2, (points[7] + points[9]) / 2];
    const place = (px: number, py: number, radius: number) => ({ x: px / wide, y: py / tall, radius: radius / tall });
    return { x: x / wide, y: y / tall, width: w / wide, height: h / tall, features: [place(points[0], points[1], w * 0.13), place(points[2], points[3], w * 0.13), place(mouth[0], mouth[1], w * 0.17)] };
  });
}

/** Faces as soft, solid ovals. */
export function drawFaces(faces: Face[], width: number, height: number): HTMLCanvasElement {
  const { canvas, context } = createCanvas(width, height, true);
  for (const face of faces) {
    context.save();
    context.translate((face.x + face.width / 2) * width, (face.y + face.height / 2) * height);
    context.scale(face.width * width * 0.75, face.height * height * 0.75);
    const fade = context.createRadialGradient(0, 0, 0.6, 0, 0, 1);
    fade.addColorStop(0, "#000");
    fade.addColorStop(1, "transparent");
    context.fillStyle = fade;
    context.fillRect(-1, -1, 2, 2);
    context.restore();
  }
  return canvas;
}
