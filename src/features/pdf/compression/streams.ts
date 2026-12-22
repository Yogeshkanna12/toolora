type Bytes = Uint8Array<ArrayBuffer>;

async function pipe(bytes: Uint8Array, transform: GenericTransformStream): Promise<Bytes> {
  const stream = new Blob([bytes as Bytes]).stream().pipeThrough(transform as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** zlib via the browser's native implementation, which runs off the main thread. */
export const deflate = (bytes: Uint8Array) => pipe(bytes, new CompressionStream("deflate"));
export const inflate = (bytes: Uint8Array) => pipe(bytes, new DecompressionStream("deflate"));

/** Reverses the PNG row filters used by /Predictor 10 to 15. Returns null if the data does not fit. */
export function undoPngPredictor(data: Uint8Array, rowBytes: number, pixelBytes: number, rows: number): Bytes | null {
  if (data.length < (rowBytes + 1) * rows) return null;
  const out = new Uint8Array(rowBytes * rows);
  for (let row = 0; row < rows; row++) {
    const filter = data[row * (rowBytes + 1)];
    if (filter > 4) return null;
    const source = row * (rowBytes + 1) + 1;
    const target = row * rowBytes;
    for (let i = 0; i < rowBytes; i++) {
      const left = i >= pixelBytes ? out[target + i - pixelBytes] : 0;
      const up = row ? out[target + i - rowBytes] : 0;
      const upLeft = row && i >= pixelBytes ? out[target + i - rowBytes - pixelBytes] : 0;
      let predicted = 0;
      if (filter === 1) predicted = left;
      else if (filter === 2) predicted = up;
      else if (filter === 3) predicted = (left + up) >> 1;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const a = Math.abs(p - left);
        const b = Math.abs(p - up);
        const c = Math.abs(p - upLeft);
        predicted = a <= b && a <= c ? left : b <= c ? up : upLeft;
      }
      out[target + i] = data[source + i] + predicted;
    }
  }
  return out;
}
