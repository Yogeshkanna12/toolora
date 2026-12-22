export interface Slice {
  start: number;
  end: number;
}

/**
 * Cuts a tall flow into pages without slicing through any atom. An atom taller
 * than a page has to be cut, so it simply continues on the next one.
 */
export function paginate(atoms: { top: number; bottom: number }[], flowHeight: number, firstHeight: number, nextHeight: number): Slice[] {
  const sorted = [...atoms].sort((a, b) => a.top - b.top);
  const slices: Slice[] = [];
  let start = 0;
  for (;;) {
    const height = slices.length ? nextHeight : firstHeight;
    const limit = start + height;
    const lastInk = sorted.reduce((max, atom) => Math.max(max, atom.bottom), 0);
    if (limit >= Math.min(flowHeight, Math.max(lastInk, 0)) - 0.5) {
      slices.push({ start, end: Math.max(limit, start) });
      return slices;
    }
    let end = limit;
    for (let changed = true; changed; ) {
      changed = false;
      for (const atom of sorted) {
        if (atom.top >= end) break;
        // Atoms that start at or above the page top cannot be moved down.
        if (atom.bottom > end + 0.5 && atom.top > start + 0.5) {
          end = atom.top;
          changed = true;
          break;
        }
      }
    }
    if (end <= start + 1) end = limit;
    slices.push({ start, end });
    // Skip blank space that would otherwise open the next page.
    const nextAtom = sorted.find((atom) => atom.bottom > end + 0.5);
    start = nextAtom && nextAtom.top > end ? nextAtom.top : end;
  }
}
