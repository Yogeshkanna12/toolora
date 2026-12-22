import { FAMILIES, faceKey, loadFaces, matchFamily, type Face } from "./fonts";
import { TAB_FONT, type PreparedDocx, type TabStop } from "./prepare";

/**
 * Adjusts the HTML made by docx-preview so that the browser lays it out the
 * way Word would, using only fonts we can embed in the PDF.
 */

export const MARKER_CLASS = "et-marker";
export const TAB_CLASS = "et-tab";
const PX_PER_POINT = 96 / 72;

const BASE_CSS = `
* { hyphens: manual !important; font-kerning: none !important; font-variant-ligatures: none !important;
    text-rendering: geometricPrecision; animation: none !important; transition: none !important; }
section.docx { box-shadow: none; overflow: visible !important; flex-shrink: 0; }
.docx sup, .docx sub { font-size: 65%; line-height: 0; }
section.docx > footer { display: flex; flex-direction: column; justify-content: flex-end; }
.docx p { list-style: none !important; }
.docx p.et-marked::before { content: none !important; }
/* No overflow rule here: clipping would move the baseline and stretch the line. */
.${TAB_CLASS} { display: inline-block; text-indent: 0; white-space: pre; }
`;

/** Symbol fonts store pictures at private code points. These are the ones Word uses for bullets. */
const SYMBOLS: Record<string, Record<number, string>> = {
  symbol: { 0xb7: "•", 0x2d: "−", 0xd8: "¬", 0xae: "→", 0xac: "←", 0xa3: "≤", 0xb3: "≥", 0xb4: "×", 0xb0: "°", 0xb1: "±", 0xa5: "∞" },
  wingdings: {
    0x6c: "●", 0x6e: "■", 0x6f: "□", 0x71: "□", 0x75: "◆", 0x76: "◆", 0x77: "◆", 0x9f: "•", 0xa7: "▪", 0xa8: "□", 0x6d: "○", 0xa1: "○",
    0xd8: "►", 0xe0: "→", 0xe8: "►", 0xf0: "→", 0xfb: "✗", 0xfc: "✓", 0xfd: "☒", 0xfe: "☑",
  },
};

function mapSymbols(text: string, family: string): string {
  const name = family.replace(/["']/g, "").trim().toLowerCase();
  const table = SYMBOLS[name.startsWith("wingdings") ? "wingdings" : name === "symbol" ? "symbol" : ""];
  return [...text]
    .map((character) => {
      const code = character.codePointAt(0)!;
      const isPrivate = code >= 0xf000 && code <= 0xf0ff;
      if (!isPrivate && !table) return character;
      const mapped = table?.[isPrivate ? code - 0xf000 : code];
      return mapped ?? (isPrivate ? "•" : character);
    })
    .join("");
}

export interface Normalised {
  faces: Map<string, Face>;
  /** Names of document fonts that had no width-matching stand-in. */
  substituted: string[];
}

export async function normalise(frame: Document, prepared: PreparedDocx): Promise<Normalised> {
  const style = frame.createElement("style");
  style.textContent = BASE_CSS;
  frame.head.append(style);

  separateMargins(frame);
  materialiseMarkers(frame);
  const result = await applyFonts(frame);
  applyLineHeights(frame, result.faces);
  await settleImages(frame);
  layOutTabs(frame, prepared);
  return result;
}

/** CSS overlaps the space between paragraphs; Word adds it up. */
function separateMargins(frame: Document): void {
  const changes: [HTMLElement, number][] = [];
  for (const paragraph of frame.querySelectorAll<HTMLElement>("p")) {
    const previous = paragraph.previousElementSibling;
    if (previous?.localName !== "p") continue;
    const above = parseFloat(getComputedStyle(previous).marginBottom);
    const own = parseFloat(getComputedStyle(paragraph).marginTop);
    if (above > 0 && own > 0) changes.push([paragraph, above + own]);
  }
  for (const [paragraph, margin] of changes) paragraph.style.marginTop = `${margin}px`;
}

// --- List markers -------------------------------------------------------------

const pairs = (value: string): [string, number][] =>
  value === "none" ? [] : [...value.matchAll(/([\w-]+)\s+(-?\d+)/g)].map((match) => [match[1], Number(match[2])]);

function toRoman(value: number): string {
  if (value < 1 || value > 3999) return String(value);
  const table: [number, string][] = [
    [1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"],
    [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
  ];
  let text = "";
  for (const [amount, numeral] of table) {
    while (value >= amount) {
      text += numeral;
      value -= amount;
    }
  }
  return text;
}

/** Word continues z with aa, bb, cc. */
const toLetters = (value: number) =>
  value < 1 ? String(value) : String.fromCharCode(97 + ((value - 1) % 26)).repeat(Math.ceil(value / 26));

function formatCounter(value: number, format: string): string {
  switch (format) {
    case "none": return "";
    case "lower-alpha": return toLetters(value);
    case "upper-alpha": return toLetters(value).toUpperCase();
    case "lower-roman": return toRoman(value);
    case "upper-roman": return toRoman(value).toUpperCase();
    case "decimal-leading-zero": return String(value).padStart(2, "0");
    default: return String(value);
  }
}

/**
 * Bullets and numbers are generated content, which scripts cannot measure.
 * This replays the CSS counters and inserts the same markers as real text.
 */
function materialiseMarkers(frame: Document): void {
  const counters = new Map(pairs(getComputedStyle(frame.documentElement).counterReset));
  const inserts: { paragraph: HTMLElement; text: string; tab: boolean; css: Partial<CSSStyleDeclaration> }[] = [];
  for (const paragraph of frame.querySelectorAll<HTMLElement>("p[class*='docx-num-']")) {
    for (const [name, value] of pairs(getComputedStyle(paragraph).counterSet)) counters.set(name, value);
    const before = getComputedStyle(paragraph, "::before");
    if (before.content === "none" || before.content === "normal") continue;
    for (const [name, value] of pairs(before.counterIncrement)) counters.set(name, (counters.get(name) ?? 0) + value);
    let text = "";
    for (const token of before.content.matchAll(/"((?:[^"\\]|\\.)*)"|counter\(\s*([\w-]+)\s*(?:,\s*([\w-]+)\s*)?\)/g)) {
      if (token[2]) text += formatCounter(counters.get(token[2]) ?? 0, token[3] ?? "decimal");
      else text += token[1].replace(/\\([0-9a-f]{1,6})\s?|\\(.)/gi, (_, hex, literal) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : literal));
    }
    inserts.push({
      paragraph,
      text: text.replace(/\t$/, ""),
      tab: text.endsWith("\t"),
      css: { fontFamily: before.fontFamily, fontSize: before.fontSize, fontWeight: before.fontWeight, fontStyle: before.fontStyle, color: before.color },
    });
  }
  for (const { paragraph, text, tab, css } of inserts) {
    paragraph.classList.add("et-marked");
    if (!text) continue;
    const marker = frame.createElement("span");
    marker.className = MARKER_CLASS;
    marker.textContent = text;
    Object.assign(marker.style, css);
    const nodes: Node[] = [marker];
    if (tab) {
      const span = frame.createElement("span");
      span.className = TAB_CLASS;
      nodes.push(span);
    }
    paragraph.prepend(...nodes);
  }
}

// --- Fonts ----------------------------------------------------------------------

async function applyFonts(frame: Document): Promise<Normalised> {
  const substituted = new Set<string>();
  const keys = new Set<string>([faceKey("carlito", false, false)]);
  const changes: { element: HTMLElement; family: string; smallCaps: boolean; size: number }[] = [];

  const carriesText = (element: Element) =>
    element.localName === "p" || element.localName === "li" || [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue);

  for (const element of frame.querySelectorAll<HTMLElement>("section *")) {
    if (!element.style || !carriesText(element)) continue;
    if (element.style.fontFamily.replace(/["']/g, "").startsWith(TAB_FONT)) continue;
    const computed = getComputedStyle(element);
    const name = computed.fontFamily.split(",")[0];
    for (const node of element.childNodes) {
      if (node.nodeType !== Node.TEXT_NODE || !node.nodeValue) continue;
      const mapped = mapSymbols(node.nodeValue, name);
      if (mapped !== node.nodeValue) node.nodeValue = mapped;
    }
    const isSymbol = /symbol|wingdings|webdings/i.test(name);
    const match = isSymbol ? ({ id: "sans", exact: true } as const) : matchFamily(name);
    const hasText = [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.nodeValue?.trim());
    if (!match.exact && hasText) substituted.add(name.replace(/["']/g, "").trim());
    keys.add(faceKey(match.id, Number(computed.fontWeight) >= 600, computed.fontStyle !== "normal"));
    changes.push({
      element,
      family: `"${FAMILIES[match.id].css}", sans-serif`,
      smallCaps: computed.fontVariantCaps === "small-caps",
      size: parseFloat(computed.fontSize),
    });
  }
  for (const { element, family, smallCaps, size } of changes) {
    element.style.fontFamily = family;
    if (smallCaps) {
      element.style.fontVariantCaps = "normal";
      element.style.textTransform = "uppercase";
      element.style.fontSize = `${size * 0.82}px`;
    }
  }
  return { faces: await loadFaces(keys, frame), substituted: [...substituted] };
}

/** The face an element's text uses, once `applyFonts` has run. */
export function faceKeyOf(style: CSSStyleDeclaration): string {
  const name = style.fontFamily.split(",")[0].replace(/["']/g, "").trim();
  const id = (Object.keys(FAMILIES) as (keyof typeof FAMILIES)[]).find((key) => FAMILIES[key].css === name) ?? "carlito";
  return faceKey(id, Number(style.fontWeight) >= 600, style.fontStyle !== "normal");
}

/**
 * Word's "1.15 lines" multiplies the font's natural line height, while CSS
 * multiplies the font size. A probe with a huge font reveals which paragraphs
 * use a multiple rather than a fixed height.
 */
function applyLineHeights(frame: Document, faces: Map<string, Face>): void {
  const paragraphs = [...frame.querySelectorAll<HTMLElement>("p")];
  const probes = paragraphs.map((paragraph) => {
    const probe = frame.createElement("span");
    probe.style.cssText = "font-size:1000px;position:absolute;visibility:hidden";
    paragraph.append(probe);
    return probe;
  });
  const measured = paragraphs.map((paragraph, index) => {
    const own = getComputedStyle(paragraph);
    const text = [...paragraph.querySelectorAll<HTMLElement>("span")].find((span) => span !== probes[index] && span.firstChild?.nodeType === Node.TEXT_NODE);
    const face = faces.get(faceKeyOf(text ? getComputedStyle(text) : own));
    return { own: own.lineHeight, probe: getComputedStyle(probes[index]).lineHeight, natural: face?.lineHeight ?? 1.2, empty: !paragraph.textContent && !paragraph.querySelector("img, svg") };
  });
  probes.forEach((probe) => probe.remove());
  paragraphs.forEach((paragraph, index) => {
    const { own, probe, natural, empty } = measured[index];
    const isMultiple = own !== "normal" && own !== probe;
    const multiple = isMultiple ? parseFloat(probe) / 1000 : 1;
    if (own === "normal" || isMultiple) {
      paragraph.style.lineHeight = String(multiple * natural);
      if (empty) paragraph.style.minHeight = `${multiple * natural}em`;
    }
  });
}

async function settleImages(frame: Document): Promise<void> {
  await Promise.all([...frame.images].map((image) => image.decode().catch(() => undefined)));
}

// --- Tabs -------------------------------------------------------------------------

function layOutTabs(frame: Document, { tabStops, defaultTab }: PreparedDocx): void {
  const tabs = [...frame.querySelectorAll<HTMLElement>("span")].filter((span) => {
    if (span.classList.contains(TAB_CLASS)) return true;
    const name = span.style.fontFamily.replace(/["']/g, "");
    if (!name.startsWith(TAB_FONT)) return false;
    span.dataset.stops = name.slice(TAB_FONT.length);
    span.style.fontFamily = "inherit";
    span.classList.add(TAB_CLASS);
    return true;
  });
  tabs.forEach((tab) => {
    tab.textContent = "\u00a0";
    tab.style.width = "0px";
  });

  // In reading order, because each tab moves everything after it.
  for (const tab of tabs) {
    const paragraph = tab.closest("p");
    if (!paragraph) continue;
    const style = getComputedStyle(paragraph);
    const box = paragraph.getBoundingClientRect();
    const indent = parseFloat(style.marginLeft) || 0;
    const origin = box.left - indent;
    const current = (tab.getBoundingClientRect().left - origin) / PX_PER_POINT;
    const limit = (box.right - origin) / PX_PER_POINT;
    const stops: TabStop[] = [...(tab.dataset.stops ? tabStops[Number(tab.dataset.stops)] ?? [] : [])];
    // A hanging indent works as a tab stop of its own.
    const textIndent = parseFloat(style.textIndent) || 0;
    const start = indent + (parseFloat(style.paddingLeft) || 0);
    if (textIndent < 0 && start > 0) stops.push({ position: start / PX_PER_POINT, align: "left", leader: null });
    stops.sort((a, b) => a.position - b.position);

    const stop = stops.find((item) => item.position > current + 0.5) ?? {
      position: (Math.floor((current + 0.5) / defaultTab) + 1) * defaultTab,
      align: "left" as const,
      leader: null,
    };
    let width = stop.position - current;
    if (stop.align !== "left") {
      const following = widthAfter(tab, paragraph, tabs) / PX_PER_POINT;
      width = Math.min(stop.position, limit - 0.5) - current - following * (stop.align === "center" ? 0.5 : 1);
    }
    tab.style.width = `${Math.max(width, 0) * PX_PER_POINT}px`;
    if (stop.leader) tab.dataset.leader = stop.leader;
  }
}

/** Width of the text between this tab and the next one, or the end of the line. */
function widthAfter(tab: HTMLElement, paragraph: HTMLElement, tabs: HTMLElement[]): number {
  const next = tabs[tabs.indexOf(tab) + 1];
  const range = tab.ownerDocument.createRange();
  range.setStartAfter(tab);
  if (next && paragraph.contains(next)) range.setEndBefore(next);
  else range.setEndAfter(paragraph.lastChild ?? tab);
  const line = tab.getBoundingClientRect();
  const rects = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.top < line.bottom && rect.bottom > line.top);
  return rects.length ? Math.max(...rects.map((rect) => rect.right)) - Math.min(...rects.map((rect) => rect.left)) : 0;
}
