import type { Face } from "./fonts";
import { faceKeyOf, TAB_CLASS } from "./normalise";

/** Everything below is in CSS pixels, relative to the origin passed to `extract`. */
interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Colour {
  r: number;
  g: number;
  b: number;
  a: number;
}

export type Item =
  | { kind: "text"; text: string; x: number; baseline: number; top: number; bottom: number; width: number; size: number; face: string; colour: Colour; spacing: number }
  | { kind: "glyphs"; text: string; x: number; baseline: number; top: number; bottom: number; width: number; size: number; bold: boolean; italic: boolean; colour: Colour }
  | ({ kind: "rect"; colour: Colour } & Box)
  | ({ kind: "image"; source: HTMLImageElement; crop: Box; rotation: number } & Box)
  | ({ kind: "link"; url: string } & Box);

/** A vertical span that should not be cut by a page break. */
export interface Atom {
  top: number;
  bottom: number;
}

export interface Extracted {
  items: Item[];
  atoms: Atom[];
  unreadableImages: number;
}

interface Inherited {
  underline: Colour | null;
  strike: Colour | null;
  link: string | null;
}

interface TextStyle {
  size: number;
  face: Face;
  colour: Colour;
  spacing: number;
  transform: string;
  bold: boolean;
  italic: boolean;
  hidden: boolean;
}

const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060\ufeff]/g;
const RIGHT_TO_LEFT = /[\u0590-\u08ff\ufb1d-\ufdff\ufe70-\ufeff]/;

export function parseColour(value: string): Colour {
  const parts = value.match(/[\d.]+/g)?.map(Number) ?? [0, 0, 0];
  return { r: parts[0] / 255, g: parts[1] / 255, b: parts[2] / 255, a: parts[3] ?? 1 };
}

export function extract(roots: Element[], origin: { x: number; y: number }, faces: Map<string, Face>, pageHeight: number): Extracted {
  const items: Item[] = [];
  const atoms: Atom[] = [];
  const styles = new Map<Element, TextStyle>();
  let unreadableImages = 0;

  const relative = (rect: DOMRect): Box => ({ x: rect.left - origin.x, y: rect.top - origin.y, width: rect.width, height: rect.height });

  const textStyle = (element: Element): TextStyle => {
    let style = styles.get(element);
    if (!style) {
      const computed = getComputedStyle(element);
      style = {
        size: parseFloat(computed.fontSize),
        face: faces.get(faceKeyOf(computed)) ?? faces.values().next().value!,
        colour: parseColour(computed.color),
        spacing: parseFloat(computed.letterSpacing) || 0,
        transform: computed.textTransform,
        bold: Number(computed.fontWeight) >= 600,
        italic: computed.fontStyle !== "normal",
        hidden: computed.display === "none",
      };
      styles.set(element, style);
    }
    return style;
  };

  const advance = (text: string, style: TextStyle) => {
    let units = 0;
    for (const character of text) units += style.face.font.glyphForCodePoint(character.codePointAt(0)!).advanceWidth;
    return (units / style.face.font.unitsPerEm) * style.size + [...text].length * style.spacing;
  };

  const readText = (node: Text, inherited: Inherited) => {
    const parent = node.parentElement!;
    const style = textStyle(parent);
    if (style.hidden || !node.data) return;
    const range = parent.ownerDocument.createRange();
    let run: Extract<Item, { kind: "text" | "glyphs" }> | null = null;

    const flush = () => {
      if (!run) return;
      const visible = run.text.trimEnd();
      if (visible) {
        if (run.kind === "text") run.width = advance(run.text, style);
        items.push(run);
        atoms.push({ top: run.top, bottom: run.bottom });
      }
      const box = { x: run.x, width: run.width };
      if (visible || inherited.underline) {
        const thickness = Math.max(run.size * 0.05, 0.6);
        if (inherited.underline) items.push({ kind: "rect", ...box, y: run.baseline + run.size * 0.1, height: thickness, colour: inherited.underline });
        if (inherited.strike) items.push({ kind: "rect", ...box, y: run.baseline - run.size * 0.28, height: thickness, colour: inherited.strike });
      }
      if (visible && inherited.link) items.push({ kind: "link", url: inherited.link, x: run.x, y: run.top, width: run.width, height: run.bottom - run.top });
      run = null;
    };

    const add = (raw: string, rect: DOMRect) => {
      let text = raw.replace(INVISIBLE, "").replace(/[\t\n\r]/g, " ");
      if (!text || !rect.width) return;
      if (style.transform === "uppercase") text = text.toUpperCase();
      else if (style.transform === "lowercase") text = text.toLowerCase();
      // Right-to-left scripts need shaping and reordering, which a plain text run cannot express.
      const drawable = !RIGHT_TO_LEFT.test(text) && [...text].every((character) => style.face.font.hasGlyphForCodePoint(character.codePointAt(0)!));
      const x = rect.left - origin.x;
      const top = rect.top - origin.y;
      const sameLine = run && Math.abs(run.top - top) < 1;
      if (run && sameLine && run.kind === "text" && drawable && Math.abs(run.x + advance(run.text, style) - x) < 0.35) {
        run.text += text;
        return;
      }
      if (run && sameLine && run.kind === "glyphs" && !drawable) {
        const right = Math.max(run.x + run.width, x + rect.width);
        run.text += text;
        run.x = Math.min(run.x, x);
        run.width = right - run.x;
        return;
      }
      flush();
      const shared = { text, x, top, bottom: top + rect.height, baseline: top + rect.height * style.face.ascentRatio, width: rect.width, size: style.size, colour: style.colour };
      run = drawable
        ? { kind: "text", ...shared, face: style.face.key, spacing: style.spacing }
        : { kind: "glyphs", ...shared, bold: style.bold, italic: style.italic };
    };

    for (const token of node.data.matchAll(/\s*\S+\s*?(?=\s|$)|\s+/g)) {
      const start = token.index;
      const lead = token[0].length - token[0].trimStart().length;
      // Leading spaces are measured apart, since a line may break after them.
      const pieces: [number, number][] = lead && lead < token[0].length ? [[start, start + lead], [start + lead, start + token[0].length]] : [[start, start + token[0].length]];
      for (const [from, to] of pieces) {
        range.setStart(node, from);
        range.setEnd(node, to);
        const rects = range.getClientRects();
        if (rects.length === 1) add(node.data.slice(from, to), rects[0]);
        else if (rects.length > 1) {
          // A long word broken over several lines: go character by character.
          let offset = from;
          for (const character of node.data.slice(from, to)) {
            range.setStart(node, offset);
            offset += character.length;
            range.setEnd(node, offset);
            const rect = range.getClientRects()[0];
            if (rect) add(character, rect);
          }
        }
      }
    }
    flush();
  };

  const readBox = (element: Element, computed: CSSStyleDeclaration) => {
    const isInline = computed.display === "inline";
    const background = parseColour(computed.backgroundColor);
    if (background.a > 0) {
      const rects = isInline ? [...element.getClientRects()] : [element.getBoundingClientRect()];
      for (const rect of rects) if (rect.width && rect.height) items.push({ kind: "rect", ...relative(rect), colour: background });
    }
    if (isInline) return;
    const box = relative(element.getBoundingClientRect());
    if (!box.width || !box.height) return;
    const collapsed = computed.borderCollapse === "collapse" && /^(td|th|table)$/.test(element.localName);
    for (const side of ["Top", "Right", "Bottom", "Left"] as const) {
      const width = parseFloat(computed[`border${side}Width`]);
      const line = computed[`border${side}Style`];
      if (!width || line === "none" || line === "hidden") continue;
      const colour = parseColour(computed[`border${side}Color`]);
      if (!colour.a) continue;
      const shift = collapsed ? width / 2 : 0; // Collapsed borders straddle the cell edge.
      const edge = {
        Top: { x: box.x - shift, y: box.y - shift, width: box.width + 2 * shift, height: width },
        Bottom: { x: box.x - shift, y: box.y + box.height - width + shift, width: box.width + 2 * shift, height: width },
        Left: { x: box.x - shift, y: box.y - shift, width, height: box.height + 2 * shift },
        Right: { x: box.x + box.width - width + shift, y: box.y - shift, width, height: box.height + 2 * shift },
      }[side];
      items.push({ kind: "rect", ...edge, colour });
    }
  };

  const readImage = (image: HTMLImageElement) => {
    if (!image.naturalWidth) {
      unreadableImages += 1;
      return;
    }
    const outer = relative(image.getBoundingClientRect());
    const { offsetWidth: width, offsetHeight: height } = image;
    if (!width || !height) return;
    const rotation = Number(/rotate\((-?[\d.]+)deg\)/.exec(image.style.transform)?.[1] ?? 0);
    // Cropping arrives as clip-path: rect(top right bottom left), in percent.
    const clip = image.style.clipPath.match(/-?[\d.]+(?=%)/g)?.map((value) => Number(value) / 100);
    const crop = clip?.length === 4 ? { x: clip[3], y: clip[0], width: clip[1] - clip[3], height: clip[2] - clip[0] } : { x: 0, y: 0, width: 1, height: 1 };
    const centre = { x: outer.x + outer.width / 2, y: outer.y + outer.height / 2 };
    const box = { x: centre.x - width / 2, y: centre.y - height / 2, width, height };
    items.push({ kind: "image", source: image, crop, rotation, ...box });
    atoms.push({ top: outer.y, bottom: outer.y + outer.height });
  };

  const readTab = (tab: HTMLElement, inherited: Inherited) => {
    const leader = tab.dataset.leader;
    const rect = tab.getBoundingClientRect();
    if (!rect.width) return;
    const style = textStyle(tab);
    const top = rect.top - origin.y;
    const bottom = rect.bottom - origin.y;
    const baseline = top + rect.height * style.face.ascentRatio;
    const line = { kind: "rect" as const, x: rect.left - origin.x, y: baseline + style.size * 0.1, width: rect.width, height: Math.max(style.size * 0.05, 0.6) };
    if (leader === "dot" || leader === "middleDot" || leader === "hyphen") {
      const character = leader === "hyphen" ? "-" : leader === "dot" ? "." : "·";
      const step = advance(character, style);
      const count = Math.floor((rect.width - step) / step);
      if (count > 0) {
        const width = count * step;
        items.push({ kind: "text", text: character.repeat(count), x: rect.right - origin.x - width - step / 2, baseline, top, bottom, width, size: style.size, face: style.face.key, colour: style.colour, spacing: 0 });
      }
    } else if (leader) items.push({ ...line, colour: style.colour });
    if (inherited.underline) items.push({ ...line, colour: inherited.underline });
  };

  const walk = (node: Node, inherited: Inherited) => {
    if (node.nodeType === Node.TEXT_NODE) return readText(node as Text, inherited);
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const element = node as HTMLElement;
    if (element.localName === "img") return readImage(element as HTMLImageElement);
    if (element.localName === "svg") {
      const picture = element.querySelector("image");
      if (picture) unreadableImages += 1;
      return;
    }
    if (element.classList.contains(TAB_CLASS)) return readTab(element, inherited);

    const computed = getComputedStyle(element);
    if (computed.display === "none") return;
    readBox(element, computed);

    const next = { ...inherited };
    const decoration = computed.textDecorationLine;
    if (decoration.includes("underline")) next.underline = parseColour(computed.textDecorationColor);
    if (decoration.includes("line-through")) next.strike = parseColour(computed.textDecorationColor);
    if (element.localName === "a") {
      const href = element.getAttribute("href") ?? "";
      if (/^(https?:|mailto:)/i.test(href)) next.link = href;
    }

    const firstItem = items.length;
    element.childNodes.forEach((childNode) => walk(childNode, next));

    if (element.localName === "p") keepTogether(element, items.slice(firstItem));
    if (element.localName === "tr") {
      const { y, height } = relative(element.getBoundingClientRect());
      if (height < pageHeight * 0.6) atoms.push({ top: y, bottom: y + height });
    }
  };

  /** Two lines minimum on each side of a break, and no heading left alone at the foot of a page. */
  const keepTogether = (paragraph: Element, own: Item[]) => {
    const lines: Atom[] = [];
    for (const item of own) {
      if (item.kind !== "text" && item.kind !== "glyphs") continue;
      const line = lines.find((known) => item.top < known.bottom - 2 && item.bottom > known.top + 2);
      if (line) {
        line.top = Math.min(line.top, item.top);
        line.bottom = Math.max(line.bottom, item.bottom);
      } else lines.push({ top: item.top, bottom: item.bottom });
    }
    if (!lines.length) return;
    lines.sort((a, b) => a.top - b.top);
    if (lines.length > 1) {
      atoms.push({ top: lines[0].top, bottom: lines[1].bottom });
      atoms.push({ top: lines.at(-2)!.top, bottom: lines.at(-1)!.bottom });
    }
    const following = paragraph.nextElementSibling;
    if (following && /docx_(heading|title|subtitle)/i.test(paragraph.className)) {
      const box = relative(following.getBoundingClientRect());
      atoms.push({ top: lines[0].top, bottom: box.y + Math.min(box.height, (lines[0].bottom - lines[0].top) * 1.5) });
    }
  };

  for (const root of roots) walk(root, { underline: null, strike: null, link: null });
  return { items, atoms, unreadableImages };
}
