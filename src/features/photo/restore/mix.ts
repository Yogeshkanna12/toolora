import { surroundings, type Tone } from "./tone";

/** All from 0 to 100, and each can be changed after the AI has finished. */
export interface Settings {
  /** Turns everything except the damage repair up or down together. */
  strength: number;
  damage: number;
  noise: number;
  sharpness: number;
  light: number;
  evenness: number;
  colour: number;
  /** A black-and-white or sepia print. The AI then changes brightness only. */
  mono: boolean;
  /** For those prints: keep the brown or yellow of the paper. */
  keepTone: boolean;
}

/** The same strip of the picture in every version, as red, green, blue and opacity. */
export interface Strips {
  original: Uint8ClampedArray;
  repaired: Uint8ClampedArray;
  /** The repaired picture at the size the AI worked at, enlarged again. */
  worked: Uint8ClampedArray;
  /** The same, without grain. */
  quiet: Uint8ClampedArray;
  /** The same, without grain and sharper. */
  sharp: Uint8ClampedArray;
  /** How much of a face is here, in its opacity. Faces are sharpened less. */
  faces: Uint8ClampedArray;
}

export interface Place {
  /** Where the strip starts, and the size of the whole picture. */
  y: number;
  width: number;
  height: number;
}

const luma = (data: ArrayLike<number>, i: number) => data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
/** Differences below this are grain, above it detail. */
const FINE = 14;

/**
 * Combines the versions of a picture. The AI's work is added as a difference,
 * so whatever it left alone stays exactly as it was in the original.
 */
export function mixStrip(strips: Strips, tone: Tone, settings: Settings, place: Place, out: Uint8ClampedArray): void {
  const { original, repaired, worked, quiet, sharp, faces } = strips;
  const all = settings.strength / 100;
  const damage = settings.damage / 100;
  const noise = (settings.noise / 100) * all;
  const sharpness = (settings.sharpness / 100) * all;
  const light = (settings.light / 100) * all;
  const even = (settings.evenness / 100) * all * 0.6;
  const colour = (settings.colour / 100) * all;
  const pixel = new Float32Array(3);
  for (let i = 0; i < original.length; i += 4) {
    for (let c = 0; c < 3; c++) pixel[c] = original[i + c] + (repaired[i + c] - original[i + c]) * damage;

    // Detail finer than the AI worked at: faint is grain, strong is real.
    const crisp = sharpness * (1 - (faces[i + 3] / 255) * 0.5);
    if (settings.mono) {
      const fine = luma(repaired, i) - luma(worked, i);
      const change = (luma(quiet, i) - luma(worked, i)) * noise - fine * noise * (1 - (fine * fine) / (fine * fine + FINE * FINE)) + (luma(sharp, i) - luma(quiet, i)) * crisp;
      for (let c = 0; c < 3; c++) pixel[c] += change;
    } else {
      for (let c = 0; c < 3; c++) {
        const fine = repaired[i + c] - worked[i + c];
        pixel[c] += (quiet[i + c] - worked[i + c]) * noise - fine * noise * (1 - (fine * fine) / (fine * fine + FINE * FINE)) + (sharp[i + c] - quiet[i + c]) * crisp;
      }
    }

    if (even) {
      const at = i / 4;
      const x = at % place.width;
      const near = surroundings(tone.field, (x + 0.5) / place.width, (place.y + (at - x) / place.width + 0.5) / place.height);
      const gain = 1 + even * (Math.min(1.8, Math.max(0.6, (tone.field.middle + 12) / (near + 12))) - 1);
      for (let c = 0; c < 3; c++) pixel[c] *= gain;
    }

    if (settings.mono) {
      const y = luma(pixel, 0);
      const level = Math.min(255, Math.max(0, Math.round(y)));
      const lit = y + (tone.light[level] - level) * light;
      for (let c = 0; c < 3; c++) {
        const own = pixel[c] - y;
        const print = settings.keepTone ? tone.tint[level * 3 + c] : 0;
        // Leaving the tone out is a choice of its own, whatever the strength.
        out[i + c] = lit + (settings.keepTone ? own + (print - own) * colour : 0);
      }
    } else {
      for (let c = 0; c < 3; c++) {
        const level = Math.min(255, Math.max(0, Math.round(pixel[c])));
        const plain = (tone.light[level] - level) * light;
        const balanced = tone.colours[c][level] - tone.light[level];
        out[i + c] = pixel[c] + plain + balanced * colour;
      }
    }
    out[i + 3] = original[i + 3];
  }
}

/** Sensible noise reduction for a picture, from how much grain the AI found in it. */
export function suggestNoise(worked: Uint8ClampedArray, quiet: Uint8ClampedArray): number {
  const counts = new Uint32Array(256);
  for (let i = 0; i < worked.length; i += 4) counts[Math.round(Math.abs(luma(worked, i) - luma(quiet, i)))]++;
  // The middle value ignores edges and leftover damage. Fractions matter, because clean photos lie below 1.
  let sum = 0;
  let middle = 0;
  const half = worked.length / 8;
  for (let value = 0; value < 256; value++) {
    if (sum + counts[value] >= half) {
      middle = value + (half - sum) / counts[value] - 0.5;
      break;
    }
    sum += counts[value];
  }
  return Math.round(Math.min(90, Math.max(20, 10 + middle * 16)) / 5) * 5;
}
