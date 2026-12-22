import type { Font } from "@pdf-lib/fontkit";

export type FamilyId = "sans" | "serif" | "mono" | "carlito" | "caladea";

interface Family {
  /** Name the layout frame knows the family by. Unique, so local fonts never interfere. */
  css: string;
  file: string;
  label: string;
}

export const FAMILIES: Record<FamilyId, Family> = {
  sans: { css: "ET Sans", file: "LiberationSans", label: "Liberation Sans" },
  serif: { css: "ET Serif", file: "LiberationSerif", label: "Liberation Serif" },
  mono: { css: "ET Mono", file: "LiberationMono", label: "Liberation Mono" },
  carlito: { css: "ET Carlito", file: "Carlito", label: "Carlito" },
  caladea: { css: "ET Caladea", file: "Caladea", label: "Caladea" },
};

/** Fonts whose stand-in has the same letter widths, so lines break in the same places. */
const EXACT: Record<string, FamilyId> = {
  arial: "sans",
  helvetica: "sans",
  "liberation sans": "sans",
  "times new roman": "serif",
  times: "serif",
  "liberation serif": "serif",
  "courier new": "mono",
  courier: "mono",
  "liberation mono": "mono",
  calibri: "carlito",
  carlito: "carlito",
  cambria: "caladea",
  caladea: "caladea",
};

const SERIF = /georgia|garamond|palatino|book antiqua|bookman|baskerville|century|didot|bodoni|constantia|serif|roman|merriweather|playfair|lora|minion|caslon|charter|sylfaen|ming|song|batang/i;
const MONO = /mono|consolas|courier|menlo|code|typewriter|lucida console/i;

export interface FontMatch {
  id: FamilyId;
  exact: boolean;
}

export function matchFamily(name: string): FontMatch {
  const clean = name.replace(/["']/g, "").trim();
  const exact = EXACT[clean.toLowerCase()];
  if (exact) return { id: exact, exact: true };
  if (MONO.test(clean)) return { id: "mono", exact: false };
  if (SERIF.test(clean) && !/sans/i.test(clean)) return { id: "serif", exact: false };
  // Carlito is the closest free match for the newer Office sans fonts, such as Aptos.
  return { id: "carlito", exact: false };
}

export interface Face {
  key: string;
  bytes: Uint8Array;
  font: Font;
  /** Share of the text box above the baseline, as the browser measures it. */
  ascentRatio: number;
  /** Natural line height as a multiple of the font size. */
  lineHeight: number;
}

const STYLES = { "00": "Regular", "10": "Bold", "01": "Italic", "11": "BoldItalic" } as const;

export const faceKey = (id: FamilyId, bold: boolean, italic: boolean) => `${id}-${bold ? 1 : 0}${italic ? 1 : 0}`;

/** Loads the faces a document needs, both into the layout frame and for embedding. */
export async function loadFaces(keys: Iterable<string>, frame: Document): Promise<Map<string, Face>> {
  const { default: fontkit } = await import("@pdf-lib/fontkit");
  const faces = new Map<string, Face>();
  await Promise.all(
    [...new Set(keys)].map(async (key) => {
      const [id, style] = key.split("-") as [FamilyId, keyof typeof STYLES];
      const family = FAMILIES[id];
      const response = await fetch(`/fonts/${family.file}-${STYLES[style]}.ttf`);
      if (!response.ok) throw new Error("Failed to load font");
      const buffer = await response.arrayBuffer();
      const face = new FontFace(family.css, buffer, {
        weight: style[0] === "1" ? "700" : "400",
        style: style[1] === "1" ? "italic" : "normal",
      });
      frame.fonts.add(await face.load());
      const font = fontkit.create(new Uint8Array(buffer));
      const probe = frame.createElement("span");
      probe.textContent = "x";
      probe.style.cssText = `position:absolute;visibility:hidden;font:${style[1] === "1" ? "italic" : "normal"} ${style[0] === "1" ? 700 : 400} 100px/normal "${family.css}"`;
      frame.body.append(probe);
      const lineHeight = probe.getBoundingClientRect().height / 100;
      probe.remove();
      const context = document.createElement("canvas").getContext("2d")!;
      document.fonts.add(face);
      context.font = `${style[1] === "1" ? "italic" : "normal"} ${style[0] === "1" ? 700 : 400} 100px "${family.css}"`;
      const metrics = context.measureText("x");
      document.fonts.delete(face);
      const { fontBoundingBoxAscent: ascent, fontBoundingBoxDescent: descent } = metrics;
      faces.set(key, { key, bytes: new Uint8Array(buffer), font, ascentRatio: ascent / (ascent + descent), lineHeight });
    }),
  );
  return faces;
}

type Fontkit = typeof import("@pdf-lib/fontkit");

/**
 * fontkit's subsetter writes glyph offsets in units of two bytes but does not
 * pad glyphs, so fonts with odd-length outlines (Carlito, for one) lose
 * letters. This pads each glyph as it is added.
 */
export function withPaddedSubsets(fontkit: Fontkit): Fontkit {
  interface Subset {
    glyf: Uint8Array[];
    offset: number;
    _addGlyph: (id: number) => number;
  }
  return {
    ...fontkit,
    create(...args: Parameters<Fontkit["create"]>) {
      const font = fontkit.create(...args);
      const createSubset = font.createSubset.bind(font);
      font.createSubset = () => {
        const subset = createSubset() as unknown as Subset;
        const addGlyph = subset._addGlyph;
        subset._addGlyph = function (this: Subset, id) {
          const index = addGlyph.call(this, id);
          const glyph = this.glyf[index];
          const padding = (4 - (glyph.length % 4)) % 4;
          if (padding) {
            // The encoder calls Buffer methods, so stay within fontkit's own Buffer class.
            const { concat } = glyph.constructor as unknown as { concat: (parts: Uint8Array[]) => Uint8Array };
            this.glyf[index] = concat([glyph, new Uint8Array(padding)]);
            this.offset += padding;
          }
          return index;
        };
        return subset as unknown as ReturnType<typeof createSubset>;
      };
      return font;
    },
  };
}
