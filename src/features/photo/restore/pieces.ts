/** Position in a line of `length`, mirrored at both ends. Fills what a model wants to see beyond the edge. */
export function mirror(at: number, length: number): number {
  if (length === 1) return 0;
  const turn = 2 * (length - 1);
  const place = ((at % turn) + turn) % turn;
  return place < length ? place : turn - place;
}

/** Where pieces of the picture start, so that their middles cover all of it. */
export function pieceStarts(length: number, size: number, edge: number): number[] {
  if (length <= size) return [0];
  const count = Math.ceil((length - 2 * edge) / (size - 2 * edge));
  return Array.from({ length: count }, (_, i) => Math.round((i * (length - size)) / (count - 1)));
}
