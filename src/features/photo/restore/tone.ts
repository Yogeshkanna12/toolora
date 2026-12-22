import { lightCurves, measureLight } from "../light";

const luma = (data: ArrayLike<number>, i: number) => data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;

/** What a picture's tones are like, and how to put them right. Measured once, applied in any strength. */
export interface Tone {
  /** Whether it looks black and white, or toned in one colour such as sepia. */
  mono: boolean;
  /** For each brightness, how far red, green and blue lie from grey. The colour of the print itself. */
  tint: Float32Array;
  /** Brings back contrast. One curve for all colours, so that it does not shift them. */
  light: Uint8ClampedArray;
  /** Does the same for each colour on its own, which also removes a colour cast. */
  colours: Uint8ClampedArray[];
  /** How bright each part of the picture is, on a small grid, and overall. */
  field: { width: number; height: number; values: Float32Array; middle: number };
}

const GRID = 24;

export function measureTone({ data, width, height }: ImageData): Tone {
  const sums = new Float64Array(256 * 3);
  const counts = new Uint32Array(256);
  const across = Math.max(2, Math.round((GRID * width) / Math.max(width, height)));
  const down = Math.max(2, Math.round((GRID * height) / Math.max(width, height)));
  const cells = new Float64Array(across * down);
  const filled = new Uint32Array(across * down);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const y = luma(data, i);
    const level = Math.round(y);
    counts[level]++;
    for (let c = 0; c < 3; c++) sums[level * 3 + c] += data[i + c] - y;
    const at = i / 4;
    const cell = Math.min(down - 1, Math.floor((Math.floor(at / width) / height) * down)) * across + Math.min(across - 1, Math.floor(((at % width) / width) * across));
    cells[cell] += y;
    filled[cell]++;
  }

  // The average colour at each brightness, taken over its neighbours so that rare tones follow them.
  const average = (start: number) => {
    const result = new Float32Array(256 * 3);
    for (let level = 0; level < 256; level++) {
      for (let reach = start; ; reach += 8) {
        let count = 0;
        const sum = [0, 0, 0];
        for (let near = Math.max(0, level - reach); near <= Math.min(255, level + reach); near++) {
          count += counts[near];
          for (let c = 0; c < 3; c++) sum[c] += sums[near * 3 + c];
        }
        if (count < 20 && reach < 256) continue;
        for (let c = 0; c < 3; c++) result[level * 3 + c] = count ? sum[c] / count : 0;
        break;
      }
    }
    return result;
  };
  const tint = average(6);
  const measured = measureLight(data);
  const values = new Float32Array(across * down);
  let middle = 0;
  for (let i = 0; i < values.length; i++) middle += values[i] = filled[i] ? cells[i] / filled[i] : 128;
  return {
    mono: isMono({ data, width, height } as ImageData, average(28)),
    tint,
    light: lightCurves({ ...measured, channels: [measured.luma, measured.luma, measured.luma] }, true)[0],
    colours: lightCurves(measured, true),
    field: { width: across, height: down, values: soften(values, across, down), middle: middle / values.length },
  };
}

/**
 * In a print with one tone, brightness alone tells the colour. Muted colour photos
 * come close, so this is strict: taking real colours for stains would be worse
 * than leaving a stain. Averages of small blocks keep grain out of it.
 */
function isMono({ data, width, height }: ImageData, tint: Float32Array): boolean {
  const BLOCK = 4;
  let same = 0;
  let total = 0;
  for (let y = 0; y < height; y += BLOCK) {
    for (let x = 0; x < width; x += BLOCK) {
      const sum = [0, 0, 0];
      let count = 0;
      for (let py = y; py < Math.min(height, y + BLOCK); py++) {
        for (let px = x; px < Math.min(width, x + BLOCK); px++) {
          const i = (py * width + px) * 4;
          if (data[i + 3] < 128) continue;
          for (let c = 0; c < 3; c++) sum[c] += data[i + c];
          count++;
        }
      }
      if (!count) continue;
      const [r, g, b] = sum.map((value) => value / count);
      const light = r * 0.299 + g * 0.587 + b * 0.114;
      const level = Math.round(light) * 3;
      const apart = Math.abs(r - light - tint[level]) + Math.abs(b - light - tint[level + 2]);
      if (apart / (light + 25) < 0.075) same++;
      total++;
    }
  }
  return total > 0 && same / total > 0.9;
}

/** Three small averages in a row come close to a smooth, round blur. */
function soften(values: Float32Array, width: number, height: number): Float32Array {
  let from = values;
  for (let pass = 0; pass < 3; pass++) {
    const to = new Float32Array(from.length);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let count = 0;
        for (let dy = -2; dy <= 2; dy++) {
          for (let dx = -2; dx <= 2; dx++) {
            if (x + dx < 0 || y + dy < 0 || x + dx >= width || y + dy >= height) continue;
            sum += from[(y + dy) * width + x + dx];
            count++;
          }
        }
        to[y * width + x] = sum / count;
      }
    }
    from = to;
  }
  return from;
}

/** Brightness of the surroundings at a place in the picture, from 0 to 1 in both directions. */
export function surroundings({ width, height, values }: Tone["field"], x: number, y: number): number {
  const fx = Math.min(width - 1, Math.max(0, x * width - 0.5));
  const fy = Math.min(height - 1, Math.max(0, y * height - 0.5));
  const [left, top] = [Math.floor(fx), Math.floor(fy)];
  const [right, bottom] = [Math.min(width - 1, left + 1), Math.min(height - 1, top + 1)];
  const [h, v] = [fx - left, fy - top];
  return (values[top * width + left] * (1 - h) + values[top * width + right] * h) * (1 - v) + (values[bottom * width + left] * (1 - h) + values[bottom * width + right] * h) * v;
}
