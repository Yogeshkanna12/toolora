// Converts Instrument Serif to the outline format three.js reads, for the 3D
// introduction. Run by hand if the font changes: node scripts/build-title-font.mjs
import { readFile, writeFile } from "node:fs/promises";
import fontkit from "@pdf-lib/fontkit";

const root = new URL("../public/fonts/", import.meta.url);
const font = fontkit.create(await readFile(new URL("InstrumentSerif-Regular.ttf", root)));
const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789 .,&!?-'+";
const round = (value) => Math.round(value);

const glyphs = {};
for (const character of characters) {
  const glyph = font.glyphForCodePoint(character.codePointAt(0));
  const outline = glyph.path.commands.map(({ command, args }) => {
    const p = args.map(round);
    // three.js expects the end point before the control points.
    if (command === "moveTo") return `m ${p.join(" ")}`;
    if (command === "lineTo") return `l ${p.join(" ")}`;
    if (command === "quadraticCurveTo") return `q ${p[2]} ${p[3]} ${p[0]} ${p[1]}`;
    if (command === "bezierCurveTo") return `b ${p[4]} ${p[5]} ${p[0]} ${p[1]} ${p[2]} ${p[3]}`;
    return "z";
  });
  glyphs[character] = { ha: round(glyph.advanceWidth), o: outline.join(" ") };
}

await writeFile(
  new URL("instrument-serif.outlines.json", root),
  JSON.stringify({
    glyphs,
    familyName: "Instrument Serif",
    ascender: font.ascent,
    descender: font.descent,
    underlinePosition: font.underlinePosition,
    underlineThickness: font.underlineThickness,
    boundingBox: { xMin: font.bbox.minX, yMin: font.bbox.minY, xMax: font.bbox.maxX, yMax: font.bbox.maxY },
    resolution: font.unitsPerEm,
    original_font_information: {},
  }),
);
