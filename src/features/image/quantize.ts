import { throwIfAborted, yieldToBrowser } from "@/lib/errors";

export interface IndexedImage {
  /** RGBA, four bytes per colour. */
  palette: Uint8Array;
  indices: Uint8Array;
  /** True when every pixel kept its exact colour. */
  exact: boolean;
}

/** Bins of 5 bits for red, green and blue and 4 for alpha. */
const BINS = 1 << 19;
const binOf = (r: number, g: number, b: number, a: number) => ((r >> 3) << 14) | ((g >> 3) << 9) | ((b >> 3) << 4) | (a >> 4);
const PIXELS_PER_TURN = 1_000_000;

/**
 * Reduces an image to a small palette, which is what makes PNG files shrink.
 * Median cut finds the colours, k-means refines them, and error diffusion
 * hides the steps between them.
 */
export async function quantize(data: Uint8ClampedArray, width: number, height: number, colours: number, signal: AbortSignal): Promise<IndexedImage> {
  const exact = exactPalette(data, colours);
  if (exact) return exact;
  await yieldToBrowser();
  throwIfAborted(signal);

  const count = new Float64Array(BINS);
  const sums = [0, 1, 2, 3].map(() => new Float64Array(BINS));
  let transparent = false;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) {
      transparent = true;
      continue;
    }
    const bin = binOf(data[i], data[i + 1], data[i + 2], data[i + 3]);
    count[bin] += 1;
    for (let c = 0; c < 4; c++) sums[c][bin] += data[i + c];
  }
  const points: Point[] = [];
  for (let bin = 0; bin < BINS; bin++) {
    if (count[bin]) points.push({ weight: count[bin], at: sums.map((sum) => sum[bin] / count[bin]) });
  }
  await yieldToBrowser();
  throwIfAborted(signal);

  const centres = refine(points, medianCut(points, colours - (transparent ? 1 : 0)));
  if (transparent) centres.unshift([0, 0, 0, 0]);
  const palette = Uint8Array.from(centres.flat().map(Math.round));
  await yieldToBrowser();
  const indices = await diffuse(data, width, height, palette, transparent, signal);
  return { palette, indices, exact: false };
}

/** Screenshots and logos often have few colours already, and then nothing needs to be lost. */
function exactPalette(data: Uint8ClampedArray, limit: number): IndexedImage | null {
  const pixels = new Uint32Array(data.buffer, data.byteOffset, data.length / 4);
  const seen = new Map<number, number>();
  const indices = new Uint8Array(pixels.length);
  const palette: number[] = [];
  let last = -1;
  let lastIndex = 0;
  for (let i = 0; i < pixels.length; i++) {
    const value = data[i * 4 + 3] === 0 ? 0 : pixels[i];
    if (value !== last) {
      let index = seen.get(value);
      if (index === undefined) {
        if (seen.size === limit) return null;
        index = seen.size;
        seen.set(value, index);
        palette.push(...(value === 0 ? [0, 0, 0, 0] : data.subarray(i * 4, i * 4 + 4)));
      }
      last = value;
      lastIndex = index;
    }
    indices[i] = lastIndex;
  }
  return { palette: Uint8Array.from(palette), indices, exact: true };
}

interface Point {
  weight: number;
  at: number[];
}

interface Box {
  points: Point[];
  mean: number[];
  /** Widest channel, and how much splitting along it could gain. */
  axis: number;
  spread: number;
}

function toBox(points: Point[]): Box {
  let weight = 0;
  const total = [0, 0, 0, 0];
  const squares = [0, 0, 0, 0];
  for (const point of points) {
    weight += point.weight;
    for (let c = 0; c < 4; c++) {
      total[c] += point.at[c] * point.weight;
      squares[c] += point.at[c] ** 2 * point.weight;
    }
  }
  const mean = total.map((value) => value / weight);
  const spreads = squares.map((value, c) => value - mean[c] ** 2 * weight);
  const spread = Math.max(...spreads);
  return { points, mean, axis: spreads.indexOf(spread), spread: points.length > 1 ? spread : 0 };
}

function medianCut(points: Point[], colours: number): number[][] {
  const boxes = [toBox(points)];
  while (boxes.length < colours) {
    let widest = 0;
    for (let i = 1; i < boxes.length; i++) if (boxes[i].spread > boxes[widest].spread) widest = i;
    const { points: inside, mean, axis, spread } = boxes[widest];
    if (spread < 1e-6) break;
    const low = inside.filter((point) => point.at[axis] <= mean[axis]);
    const high = inside.filter((point) => point.at[axis] > mean[axis]);
    if (!low.length || !high.length) {
      boxes[widest].spread = 0;
      continue;
    }
    boxes.splice(widest, 1, toBox(low), toBox(high));
  }
  return boxes.map((box) => box.mean);
}

function refine(points: Point[], centres: number[][]): number[][] {
  for (let round = 0; round < 3; round++) {
    const last = round === 2;
    const groups = centres.map(() => ({ weight: 0, total: [0, 0, 0, 0], main: null as Point | null }));
    for (const point of points) {
      let best = 0;
      let bestDistance = Infinity;
      for (let i = 0; i < centres.length; i++) {
        const centre = centres[i];
        const distance = (point.at[0] - centre[0]) ** 2 + (point.at[1] - centre[1]) ** 2 + (point.at[2] - centre[2]) ** 2 + (point.at[3] - centre[3]) ** 2;
        if (distance < bestDistance) {
          best = i;
          bestDistance = distance;
        }
      }
      const group = groups[best];
      group.weight += point.weight;
      for (let c = 0; c < 4; c++) group.total[c] += point.at[c] * point.weight;
      if (!group.main || point.weight > group.main.weight) group.main = point;
    }
    centres = centres.map((centre, i) => {
      const { weight, total, main } = groups[i];
      if (!weight || !main) return centre;
      // A flat background keeps its own colour instead of drifting towards its neighbours.
      if (last && main.weight > weight / 2) return main.at;
      return total.map((value) => value / weight);
    });
  }
  return centres;
}

/** Floyd-Steinberg error diffusion. */
async function diffuse(data: Uint8ClampedArray, width: number, height: number, palette: Uint8Array, transparent: boolean, signal: AbortSignal): Promise<Uint8Array> {
  const indices = new Uint8Array(width * height);
  const nearest = new Int16Array(BINS).fill(-1);
  const first = transparent ? 1 : 0;
  const colours = palette.length / 4;
  let current = new Float32Array((width + 2) * 4);
  let next = new Float32Array((width + 2) * 4);
  const rowsPerTurn = Math.max(1, Math.floor(PIXELS_PER_TURN / width));
  const wanted = [0, 0, 0, 0];

  for (let y = 0; y < height; y++) {
    if (y % rowsPerTurn === rowsPerTurn - 1) {
      await yieldToBrowser();
      throwIfAborted(signal);
    }
    next.fill(0);
    for (let x = 0; x < width; x++) {
      const pixel = (y * width + x) * 4;
      if (data[pixel + 3] === 0) continue; // Index 0 is the transparent entry.
      const slot = (x + 1) * 4;
      for (let c = 0; c < 4; c++) wanted[c] = Math.max(0, Math.min(255, data[pixel + c] + current[slot + c]));
      const bin = binOf(wanted[0], wanted[1], wanted[2], wanted[3]);
      let index = nearest[bin];
      if (index < 0) {
        let bestDistance = Infinity;
        for (let i = first; i < colours; i++) {
          const p = i * 4;
          const distance = (wanted[0] - palette[p]) ** 2 + (wanted[1] - palette[p + 1]) ** 2 + (wanted[2] - palette[p + 2]) ** 2 + (wanted[3] - palette[p + 3]) ** 2;
          if (distance < bestDistance) {
            index = i;
            bestDistance = distance;
          }
        }
        nearest[bin] = index;
      }
      indices[pixel / 4] = index;
      for (let c = 0; c < 4; c++) {
        const error = wanted[c] - palette[index * 4 + c];
        // Tiny errors only add noise, which costs bytes and is not visible.
        if (error > -2 && error < 2) continue;
        current[slot + 4 + c] += (error * 7) / 16;
        next[slot - 4 + c] += (error * 3) / 16;
        next[slot + c] += (error * 5) / 16;
        next[slot + 4 + c] += error / 16;
      }
    }
    [current, next] = [next, current];
  }
  return indices;
}
