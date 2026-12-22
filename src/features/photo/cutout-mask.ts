/** The models' answers are laid over each other as squares of this size, whatever the shape of the photo. */
export const MASK_SIZE = 1024;

/** `auto` keeps people when there are any, and otherwise whatever stands out. */
export type Keep = "auto" | "person" | "all";

export interface Layers {
  person: boolean;
  /** What stands out, from 0 to 1. Exact edges, but it can take dark trousers for part of a dark sofa. */
  front: Float32Array | null;
  /** What belongs to a person. Rough edges, but complete. */
  body: Float32Array | null;
}

const smoothstep = (value: number, from: number, to: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** Average over a square around each pixel. Edges of the picture count what is inside it. */
export function blur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  if (radius < 1) return values;
  const pass = (from: Float32Array, to: Float32Array, lines: number, length: number, line: number, step: number) => {
    for (let l = 0; l < lines; l++) {
      const start = l * line;
      let sum = 0;
      for (let i = 0; i < Math.min(radius, length); i++) sum += from[start + i * step];
      for (let i = 0; i < length; i++) {
        if (i + radius < length) sum += from[start + (i + radius) * step];
        if (i - radius > 0) sum -= from[start + (i - radius - 1) * step];
        to[start + i * step] = sum / (Math.min(length - 1, i + radius) - Math.max(0, i - radius) + 1);
      }
    }
  };
  const across = new Float32Array(values.length);
  const result = new Float32Array(values.length);
  pass(values, across, height, width, width, 1);
  pass(across, result, width, height, 1, width);
  return result;
}

/** Shrinks (`grow` false) or grows an area by `radius` pixels. */
function resizeArea(area: Float32Array, size: number, radius: number, grow: boolean): Float32Array {
  return blur(area, size, size, radius).map((share) => (grow ? (share > 1e-4 ? 1 : 0) : share > 1 - 1e-4 ? 1 : 0));
}

/** Visits each connected piece of an area. `edge` tells whether it reaches the edge of the picture. */
function eachPiece(inArea: (i: number) => boolean, size: number, visit: (piece: Int32Array, edge: boolean) => void): void {
  const total = size * size;
  const seen = new Uint8Array(total);
  const queue = new Int32Array(total);
  for (let start = 0; start < total; start++) {
    if (seen[start] || !inArea(start)) continue;
    let end = 0;
    let edge = false;
    const add = (i: number) => {
      if (seen[i] || !inArea(i)) return;
      seen[i] = 1;
      queue[end++] = i;
    };
    add(start);
    for (let next = 0; next < end; next++) {
      const i = queue[next];
      const x = i % size;
      if (x === 0 || x === size - 1 || i < size || i >= total - size) edge = true;
      if (x > 0) add(i - 1);
      if (x < size - 1) add(i + 1);
      if (i >= size) add(i - size);
      if (i < total - size) add(i + size);
    }
    visit(queue.subarray(0, end), edge);
  }
}

/** The pieces of `area` of which at least `share` also lies in `other`. */
function piecesIn(area: Float32Array, from: number, other: Float32Array, otherFrom: number, share: number, size: number): Float32Array {
  const result = new Float32Array(area.length);
  eachPiece((i) => area[i] > from, size, (piece) => {
    let shared = 0;
    for (const i of piece) if (other[i] > otherFrom) shared++;
    if (shared >= piece.length * share) for (const i of piece) result[i] = 1;
  });
  return result;
}

/** Fills gaps of up to `most` pixels that are closed in on all sides, such as in a notebook that someone holds. */
function fillGaps(area: Float32Array, size: number, most: number): Float32Array {
  const result = area.slice();
  eachPiece((i) => !area[i], size, (piece, edge) => {
    if (!edge && piece.length <= most) for (const i of piece) result[i] = 1;
  });
  return result;
}

/**
 * Puts the two answers together. The exact edges are used wherever both agree.
 * Where a whole patch of a person is missing from them, the body fills it in.
 * What lies outside the body is left out, unless the exact model is sure of it
 * and it hangs together with the person: a hat, a bag, or a leg the body lacks.
 */
export function combine({ person, front, body }: Layers, keep: Keep, size = MASK_SIZE): Float32Array {
  const base = front ?? new Float32Array(size * size);
  if (!body || (keep === "auto" && !person)) return base;
  const reach = Math.round(size / 73);
  const soft = Math.round(size / 256);
  // A cushion or a bed can look like a body, but the exact model sees nothing there.
  // Narrow links to the person are cut first, so that such things come loose.
  const loosen = Math.round(size / 64);
  const cores = resizeArea(body.map((value) => (value > 0.5 ? 1 : 0)), size, loosen, false);
  const real = front ? piecesIn(cores, 0.5, front, 0.5, 0.1, size) : null;
  if (real?.some((value) => value > 0)) {
    const near = resizeArea(real, size, Math.round(size / 46), true);
    body = body.map((value, i) => value * near[i]);
  }
  const sharp = body.map((value) => smoothstep(value, 0.35, 0.65));
  const lost = blur(sharp.map((value, i) => Math.max(0, value - base[i])), size, size, Math.round(size / 102));
  const inside = blur(resizeArea(body.map((value) => (value > 0.5 ? 1 : 0)), size, reach, false), size, size, soft);
  const whole = base.map((value, i) => Math.max(inside[i], value + (Math.max(value, sharp[i]) - value) * smoothstep(lost[i], 0.12, 0.35)));
  if (keep === "all") return whole;
  let around = resizeArea(body.map((value) => (value > 0.35 ? 1 : 0)), size, reach, true);
  if (keep === "auto") {
    const attached = resizeArea(piecesIn(base, 0.4, body, 0.5, 0.15, size), size, loosen, true);
    around = around.map((value, i) => Math.max(value, attached[i]));
  }
  around = blur(fillGaps(around, size, (size * size) / 200), size, size, Math.round(soft * 1.5));
  return whole.map((value, i) => value * around[i]);
}

export interface Refinement {
  /** From 0 to 1: a crisper outline, with less of the old background's colour in it. */
  edge: number;
  /** Softness of the outline, in pixels of the result. */
  feather: number;
}

/** The opacity of each pixel, from 0 to 255, at the size of the picture. `touch` holds the brush marks: green keeps, red removes. */
export function refineMask(mask: Float32Array, width: number, height: number, { edge, feather }: Refinement, touch?: Uint8ClampedArray, size = MASK_SIZE): Uint8ClampedArray<ArrayBuffer> {
  let alpha = new Float32Array(width * height);
  const cut = 0.16 * edge;
  for (let y = 0; y < height; y++) {
    const fy = Math.min(size - 1, Math.max(0, ((y + 0.5) / height) * size - 0.5));
    const top = Math.floor(fy) * size;
    const bottom = Math.min(size - 1, Math.floor(fy) + 1) * size;
    const v = fy - Math.floor(fy);
    for (let x = 0; x < width; x++) {
      const fx = Math.min(size - 1, Math.max(0, ((x + 0.5) / width) * size - 0.5));
      const left = Math.floor(fx);
      const right = Math.min(size - 1, left + 1);
      const h = fx - left;
      const value = (mask[top + left] * (1 - h) + mask[top + right] * h) * (1 - v) + (mask[bottom + left] * (1 - h) + mask[bottom + right] * h) * v;
      alpha[y * width + x] = Math.min(1, Math.max(0, (value - cut) / (1 - 2 * cut)));
    }
  }
  if (touch) {
    for (let i = 0; i < alpha.length; i++) {
      const strength = touch[i * 4 + 3] / 255;
      if (strength) alpha[i] += ((touch[i * 4 + 1] > touch[i * 4] ? 1 : 0) - alpha[i]) * strength;
    }
  }
  // Two passes come close to a natural, round softness.
  const radius = Math.round(feather / 2);
  if (radius) alpha = blur(blur(alpha, width, height, radius), width, height, radius) as Float32Array<ArrayBuffer>;
  const result = new Uint8ClampedArray(alpha.length);
  for (let i = 0; i < alpha.length; i++) result[i] = alpha[i] * 255;
  return result;
}

/**
 * For the pixels around the outline: the colour of the subject right next to them.
 * They are a mix of subject and old background, which shows up as a halo.
 */
export function subjectColours(pixels: Uint8ClampedArray, alpha: Uint8ClampedArray, width: number, height: number): Uint8ClampedArray<ArrayBuffer> {
  const near = Math.max(2, Math.round(Math.max(width, height) / 260));
  const result = new Uint8ClampedArray(alpha.length * 4);
  const solid = Float32Array.from(alpha, (value) => (value > 247 ? 1 : 0));
  for (const radius of [near * 4, near]) {
    const weight = blur(solid, width, height, radius);
    for (let c = 0; c < 3; c++) {
      const sum = blur(solid.map((value, i) => value * pixels[i * 4 + c]), width, height, radius);
      for (let i = 0; i < alpha.length; i++) if (weight[i] > 0.02) result[i * 4 + c] = sum[i] / weight[i];
    }
    for (let i = 0; i < alpha.length; i++) if (weight[i] > 0.02) result[i * 4 + 3] = 255;
  }
  return result;
}
