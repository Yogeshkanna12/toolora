export type RangeResult = { ok: true; pages: number[]; groups: number[][] } | { ok: false; message: string };

/**
 * Parses "1-3, 5, 8-" into page numbers (1-based). `pages` is unique and
 * sorted; `groups` keeps each comma-separated part for "one file per range".
 */
export function parsePageRanges(input: string, pageCount: number): RangeResult {
  const parts = input.split(/[,;]/).map((part) => part.trim()).filter(Boolean);
  if (!parts.length) return { ok: false, message: "Enter at least one page number." };
  const groups: number[][] = [];
  for (const part of parts) {
    const match = /^(\d+)?\s*([-–—])?\s*(\d+)?$/.exec(part);
    if (!match || (!match[1] && !match[3])) {
      return { ok: false, message: `“${part}” is not a page or range. Use a format such as 1-3, 5.` };
    }
    const start = match[1] ? Number(match[1]) : 1;
    const end = match[2] ? (match[3] ? Number(match[3]) : pageCount) : start;
    if (start < 1 || end < 1 || start > pageCount || end > pageCount) {
      return { ok: false, message: `“${part}” is outside this document, which has ${pageCount} ${pageCount === 1 ? "page" : "pages"}.` };
    }
    if (start > end) return { ok: false, message: `“${part}” runs backwards. Put the smaller number first.` };
    groups.push(Array.from({ length: end - start + 1 }, (_, index) => start + index));
  }
  return { ok: true, groups, pages: [...new Set(groups.flat())].sort((a, b) => a - b) };
}

/** [1, 2, 3, 5] → "1-3, 5" */
export function formatPageRanges(pages: Iterable<number>): string {
  const sorted = [...pages].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (sorted[i + 1] === sorted[i] + 1) i++;
    parts.push(start === sorted[i] ? `${start}` : `${start}-${sorted[i]}`);
  }
  return parts.join(", ");
}
