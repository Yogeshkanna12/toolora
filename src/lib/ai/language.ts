import { assetFiles } from "@/config/assets";
import { fetchAsset } from "@/lib/assets";
import type { Answer } from "./protocol";
import type { RunModel } from "./worker";

const CLS = 101;
const SEP = 102;
const UNKNOWN = 100;

let words: Promise<Map<string, number>> | undefined;
const loadWords = () =>
  (words ??= fetchAsset(assetFiles.words)
    .then((data) => new Map(new TextDecoder().decode(data).split("\n").map((word, index) => [word.trim(), index])))
    .catch((error) => {
      words = undefined;
      throw error;
    }));

interface Piece {
  id: number;
  start: number;
  end: number;
}

/** BERT's word pieces, each with its place in the original text. */
export function pieces(text: string, table: Map<string, number>): Piece[] {
  const result: Piece[] = [];
  for (const match of text.matchAll(/[\p{L}\p{N}\p{M}]+|[^\s\p{L}\p{N}\p{M}]/gu)) {
    // Fold case and accents letter by letter, so positions stay true.
    const letters = [...match[0]].map((letter) => letter.toLowerCase().normalize("NFD").replace(/\p{M}/gu, ""));
    const starts: number[] = [];
    let position = match.index;
    for (const letter of match[0]) {
      starts.push(position);
      position += letter.length;
    }
    starts.push(position);
    const found: Piece[] = [];
    for (let from = 0; from < letters.length; ) {
      let to = letters.length;
      let id: number | undefined;
      for (; to > from; to--) {
        id = table.get((from ? "##" : "") + letters.slice(from, to).join(""));
        if (id !== undefined) break;
      }
      if (id === undefined) {
        found.splice(0, found.length, { id: UNKNOWN, start: starts[0], end: position });
        break;
      }
      found.push({ id, start: starts[from], end: starts[to] });
      from = to;
    }
    result.push(...found);
  }
  return result;
}

const int64 = (rows: number[][], width: number) => {
  const data = new BigInt64Array(rows.length * width);
  rows.forEach((row, y) => row.forEach((value, x) => (data[y * width + x] = BigInt(value))));
  return { data, dims: [rows.length, width] };
};

/** MiniLM: sentences with a similar meaning get vectors that point the same way. */
export async function embed(run: RunModel, texts: string[], report?: (value: number) => void): Promise<Float32Array[]> {
  const table = await loadWords();
  const result: Float32Array[] = [];
  const batch = 16;
  for (let at = 0; at < texts.length; at += batch) {
    const rows = texts.slice(at, at + batch).map((text) => [CLS, ...pieces(text, table).slice(0, 126).map((piece) => piece.id), SEP]);
    const width = Math.max(...rows.map((row) => row.length));
    const mask = rows.map((row) => row.map(() => 1));
    const { last_hidden_state: out } = await run("meaning", { input_ids: int64(rows, width), attention_mask: int64(mask, width), token_type_ids: int64(rows.map(() => []), width) }, ["last_hidden_state"]);
    const size = out.dims[2];
    rows.forEach((row, y) => {
      const vector = new Float32Array(size);
      for (let x = 0; x < row.length; x++) for (let i = 0; i < size; i++) vector[i] += Number(out.data[(y * width + x) * size + i]);
      const length = Math.hypot(...vector) || 1;
      result.push(vector.map((value) => value / length));
    });
    report?.(Math.min(1, (at + batch) / texts.length));
  }
  return result;
}

/** DistilBERT: points at the words in a passage that answer a question. It cannot make anything up. */
export async function answer(run: RunModel, question: string, passages: string[]): Promise<Answer | null> {
  const table = await loadWords();
  const asked = pieces(question, table).slice(0, 60).map((piece) => piece.id);
  let found: (Answer & { score: number }) | null = null;
  let total = 0;
  for (const [passage, text] of passages.entries()) {
    const body = pieces(text, table).slice(0, 380);
    const ids = [CLS, ...asked, SEP, ...body.map((piece) => piece.id), SEP];
    const { start, end } = await run("reader", { input_ids: int64([ids], ids.length), attention_mask: int64([ids.map(() => 1)], ids.length) }, ["start", "end"]);
    const first = asked.length + 2;
    for (let from = 0; from < body.length; from++) {
      for (let to = from; to < Math.min(body.length, from + 30); to++) {
        const score = Number(start.data[first + from]) + Number(end.data[first + to]);
        total += Math.exp(score);
        if (!found || score > found.score) found = { passage, start: body[from].start, end: body[to].end, confidence: 0, score };
      }
    }
  }
  if (!found) return null;
  return { passage: found.passage, start: found.start, end: found.end, confidence: Math.exp(found.score) / total };
}
