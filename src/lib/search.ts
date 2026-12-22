import { categories, getCategory, type CategoryId } from "@/config/categories";
import { tools } from "@/config/tools";

export interface SearchResult {
  key: string;
  name: string;
  description: string;
  category: CategoryId;
  categoryName: string;
  /** Missing for planned tools, which cannot be opened yet. */
  href?: string;
  toolId?: (typeof tools)[number]["id"];
}

interface IndexEntry extends SearchResult {
  nameWords: string[];
  otherWords: string[];
  /** Whole phrases such as "webp to jpg", where the order of the words matters. */
  phrases: string[];
}

const STOP_WORDS = new Set([
  "a", "an", "and", "the", "my", "to", "of", "for", "in", "into", "is", "it",
  "how", "do", "i", "me", "with", "from", "file", "files", "tool", "online", "free", "please",
]);

/** Folds different words for the same task onto one term. */
const SYNONYMS: Record<string, string> = {
  jpeg: "jpg", jpgs: "jpg", photo: "image", photos: "image", picture: "image",
  pictures: "image", pic: "image", images: "image", pdfs: "pdf",
  doc: "word", docx: "word", docs: "word",
  shrink: "compress", reduce: "compress", smaller: "compress", compressor: "compress",
  optimize: "compress", optimise: "compress", compression: "compress",
  join: "merge", combine: "merge", merger: "merge", merging: "merge",
  separate: "split", divide: "split", extract: "split", splitter: "split",
  calculator: "calculate", calculation: "calculate", calculations: "calculate",
  maths: "math", mathematics: "math", cv: "resume", converter: "convert", conversion: "convert",
  bg: "background", backgrounds: "background", erase: "remove", eraser: "remove", delete: "remove", remover: "remove", removal: "remove", removing: "remove",
  captions: "subtitle", caption: "subtitle", subtitles: "subtitle", videos: "video", clips: "clip", highlights: "highlight",
  enlarge: "upscale", bigger: "upscale", upscaler: "upscale", upscaling: "upscale", improve: "enhance", enhancer: "enhance", enhancement: "enhance",
  repair: "restore", fix: "restore", restoration: "restore", summarise: "summary", summarize: "summary", summarizer: "summary", summariser: "summary", summaries: "summary",
  silences: "silence", silent: "silence", pauses: "pause", scratches: "scratch", questions: "question", objects: "object",
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
    .map((word) => SYNONYMS[word] ?? word);
}

const index: IndexEntry[] = [
  ...tools.map((tool) => {
    const category = getCategory(tool.category);
    return {
      key: tool.id,
      name: tool.name,
      description: tool.description,
      category: tool.category,
      categoryName: category.name,
      href: tool.href,
      toolId: tool.id,
      nameWords: tokenize(tool.name),
      otherWords: tokenize([tool.description, category.name, ...tool.keywords].join(" ")),
      phrases: tool.keywords.map((keyword) => tokenize(keyword).join(" ")),
    };
  }),
  ...categories.flatMap((category) =>
    category.planned.map((planned) => ({
      key: `${category.id}-${planned.name}`,
      name: planned.name,
      description: planned.description,
      category: category.id,
      categoryName: category.name,
      nameWords: tokenize(planned.name),
      otherWords: tokenize([planned.description, category.name, ...planned.keywords].join(" ")),
      phrases: [],
    })),
  ),
];

function scoreTerm(term: string, entry: IndexEntry): number {
  if (entry.nameWords.includes(term)) return 10;
  if (entry.nameWords.some((word) => word.startsWith(term))) return 7;
  if (entry.otherWords.includes(term)) return 4;
  if (term.length > 1 && entry.otherWords.some((word) => word.startsWith(term))) return 2;
  return 0;
}

/** Ranks tools for a free-text query. Every query word must match something. */
export function searchTools(query: string): SearchResult[] {
  const all = tokenize(query);
  const meaningful = all.filter((term) => !STOP_WORDS.has(term));
  const terms = meaningful.length ? meaningful : all;
  if (!terms.length) return [];

  const phrase = all.join(" ");
  const scored = index.map((entry) => {
    const scores = terms.map((term) => scoreTerm(term, entry));
    const matched = scores.filter(Boolean).length;
    let score = scores.reduce((sum, value) => sum + value, 0);
    // "jpg to pdf" and "pdf to jpg" share every word, so order has to count.
    if (entry.nameWords.join(" ").startsWith(phrase)) score += 20;
    else if (all.length > 1 && entry.phrases.includes(phrase)) score += 15;
    if (entry.href) score += 1;
    return { entry, score, matched };
  });

  const complete = scored.filter((item) => item.matched === terms.length);
  // Long natural-language queries rarely match in full; accept a majority.
  const pool = complete.length
    ? complete
    : scored.filter((item) => item.matched > 0 && item.matched >= terms.length / 2);

  return pool.sort((a, b) => b.score - a.score).map(({ entry }) => ({
    key: entry.key,
    name: entry.name,
    description: entry.description,
    category: entry.category,
    categoryName: entry.categoryName,
    href: entry.href,
    toolId: entry.toolId,
  }));
}
