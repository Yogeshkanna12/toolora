/** Average of a (2r+1) square around each pixel, in constant time per pixel. */
function boxBlur(values: Float32Array, width: number, height: number, radius: number): Float32Array {
  const sums = new Float64Array((width + 1) * (height + 1));
  for (let y = 0; y < height; y++) {
    let row = 0;
    for (let x = 0; x < width; x++) {
      row += values[y * width + x];
      sums[(y + 1) * (width + 1) + x + 1] = sums[y * (width + 1) + x + 1] + row;
    }
  }
  const result = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    const [top, bottom] = [Math.max(0, y - radius), Math.min(height, y + radius + 1)];
    for (let x = 0; x < width; x++) {
      const [left, right] = [Math.max(0, x - radius), Math.min(width, x + radius + 1)];
      const sum = sums[bottom * (width + 1) + right] - sums[top * (width + 1) + right] - sums[bottom * (width + 1) + left] + sums[top * (width + 1) + left];
      result[y * width + x] = sum / ((bottom - top) * (right - left));
    }
  }
  return result;
}

/** Average of seven pixels in a row, in the direction (dx, dy). */
function averageAlong(values: Float32Array, width: number, height: number, dx: number, dy: number): Float32Array {
  const result = new Float32Array(values.length);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let sum = 0;
      let count = 0;
      for (let step = -3; step <= 3; step++) {
        const [px, py] = [x + dx * step, y + dy * step];
        if (px < 0 || py < 0 || px >= width || py >= height) continue;
        sum += values[py * width + px];
        count++;
      }
      result[y * width + x] = sum / count;
    }
  }
  return result;
}

/**
 * Finds thin lines that are clearly lighter or darker than both sides, and long
 * for their width. Real edges have one side alike, so most are left alone, but
 * wires and strands of hair can look the same. That is why the person checks.
 */
export function findScratches({ data, width, height }: ImageData, sensitivity: number): Uint8Array {
  const grey = new Float32Array(width * height);
  for (let i = 0; i < grey.length; i++) grey[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  const reach = Math.max(4, Math.round(Math.min(width, height) / 110));
  const local = boxBlur(grey, width, height, reach);
  const texture = boxBlur(grey.map((value, i) => Math.abs(value - local[i])), width, height, reach * 4);
  const threshold = 34 - sensitivity * 26;
  const minimum = Math.min(width, height) * (0.09 - sensitivity * 0.05);
  const result = new Uint8Array(grey.length);
  // One direction at a time, so that scratches that cross are still judged as separate lines.
  for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    // An average along the line quiets grain without thinning out a hairline.
    const along = averageAlong(grey, width, height, -dy, dx);
    const across = (dy * width + dx) * reach;
    const candidate = new Uint8Array(grey.length);
    const [edgeX, edgeY] = [dx ? reach : 0, dy ? reach : 0];
    for (let y = edgeY; y < height - edgeY; y++) {
      for (let x = edgeX; x < width - edgeX; x++) {
        const at = y * width + x;
        const limit = threshold + texture[at] * 1.2;
        const a = along[at] - along[at + across];
        const b = along[at] - along[at - across];
        // White damage is the usual kind; dark lines have to stand out more.
        if ((a > limit && b > limit) || (a < -limit * 1.5 && b < -limit * 1.5)) candidate[at] = 1;
      }
    }
    keepLines(candidate, width, height, minimum, reach * 1.6, result);
  }
  return result;
}

/** Adds what forms a line to `result`: long, and covering little of the area it spans. */
function keepLines(candidate: Uint8Array, width: number, height: number, minimum: number, thickest: number, result: Uint8Array): void {
  const seen = new Uint8Array(candidate.length);
  const grow = 2;
  for (let start = 0; start < candidate.length; start++) {
    if (!candidate[start] || seen[start]) continue;
    const members = [start];
    seen[start] = 1;
    let [x0, y0, x1, y1] = [width, height, 0, 0];
    for (let i = 0; i < members.length; i++) {
      const x = members[i] % width;
      const y = (members[i] - x) / width;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const next = (y + dy) * width + x + dx;
          if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height && candidate[next] && !seen[next]) {
            seen[next] = 1;
            members.push(next);
          }
        }
      }
    }
    const length = Math.hypot(x1 - x0 + 1, y1 - y0 + 1);
    if (length < minimum || members.length / length > Math.min(thickest, length / 5)) continue;
    for (const member of members) {
      const x = member % width;
      const y = (member - x) / width;
      for (let dy = -grow; dy <= grow; dy++) {
        for (let dx = -grow; dx <= grow; dx++) {
          if (x + dx >= 0 && x + dx < width && y + dy >= 0 && y + dy < height) result[(y + dy) * width + x + dx] = 1;
        }
      }
    }
  }
}
