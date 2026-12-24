import type { Colour } from "./deck-layout";

export interface CodeRun {
  text: string;
  colour: Colour;
}

const WORDS = new Set("False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield abstract boolean case catch char const default do double enum export extends final float fn func function implements instanceof int interface let long match mut new null package private protected public static struct super switch this throw throws true false typeof undefined unsigned use using var void bool string echo then fi done begin end module require unless until puts select insert update delete create table where group order by having join left right inner outer on values into set limit distinct primary key".split(" "));
/** Languages in which # starts a comment. In others it can be a colour or an instruction to the compiler. */
const HASH = /^(python|ruby|bash|shell|sh|r|perl|yaml|php|powershell|)$/i;

/** Colours for code, line by line. A simple reading that suits all common languages. The text itself never changes. */
export function paintCode(code: string, language = ""): CodeRun[][] {
  const comments = [HASH.test(language.trim()) && "#[^\\n]*", /^(sql|lua|haskell)$/i.test(language.trim()) ? "--[^\\n]*" : !/^(python|ruby|bash|shell|sh|r|perl|yaml|html|)$/i.test(language.trim()) && "\\/\\/[^\\n]*|\\/\\*[^]*?\\*\\/", "<!--[^]*?-->"].filter(Boolean).join("|");
  const pattern = new RegExp(`(?<comment>${comments})|(?<string>"""[^]*?"""|'''[^]*?'''|\`[^\`]*\`|"(?:\\\\.|[^"\\\\\\n])*"|'(?:\\\\.|[^'\\\\\\n])*')|(?<number>\\b\\d[\\w.]*)|(?<word>[\\p{L}_$][\\p{L}\\p{N}_$]*)|[^]`, "gu");
  const lines: CodeRun[][] = [[]];
  for (const found of code.matchAll(pattern)) {
    const { comment, string, number, word } = found.groups!;
    const sql = /^sql$/i.test(language.trim());
    const colour: Colour = comment !== undefined ? "comment" : string !== undefined ? "string" : number !== undefined ? "number"
      : word === undefined ? "codeText" : WORDS.has(sql ? word.toLowerCase() : word) ? "keyword" : /^\s*\(/.test(code.slice(found.index + word.length, found.index + word.length + 5)) ? "call" : "codeText";
    found[0].split("\n").forEach((text, i) => {
      if (i) lines.push([]);
      const line = lines[lines.length - 1];
      const last = line[line.length - 1];
      if (!text) return;
      if (last?.colour === colour) last.text += text;
      else line.push({ text, colour });
    });
  }
  return lines;
}
