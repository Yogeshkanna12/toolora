type Bytes = Uint8Array<ArrayBuffer>;

async function pipe(bytes: Uint8Array, transform: GenericTransformStream): Promise<Bytes> {
  const stream = new Blob([bytes as Bytes]).stream().pipeThrough(transform as ReadableWritablePair<Uint8Array, Uint8Array>);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** zlib via the browser's native implementation, which runs off the main thread. */
export const deflate = (bytes: Uint8Array) => pipe(bytes, new CompressionStream("deflate"));
export const inflate = (bytes: Uint8Array) => pipe(bytes, new DecompressionStream("deflate"));
