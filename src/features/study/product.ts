import { findAdditions } from "@/features/assistant/text";
import type { ProductInput, ProductTexts } from "./protocol";

/** Words that promise something. A seller can be held to them, so they must come from the seller. */
const CLAIMS = /\b(certified|certification|warranty|guaranteed?|guarantees|award[- ]winning|patented|clinically|dermatologist|medical[- ]grade|FDA|CE[- ]marked|organic|eco[- ]friendly|sustainable|recyclable|biodegradable|carbon[- ]neutral|non[- ]toxic|hypoallergenic|waterproof|water[- ]resistant|fireproof|shatterproof|unbreakable|scratch[- ]resistant|BPA[- ]free|dishwasher[- ]safe|free (?:shipping|delivery|returns)|money[- ]back|lifetime|best[- ]selling|bestseller|number one|#1|world's (?:best|first)|proven|heals?|cures?)\b/gi;

const flat = (text: string) => text.toLowerCase().replace(/[-\s]+/g, " ");

/** Figures, names and promises in the texts that the seller did not give. */
export function findClaims(input: ProductInput, texts: ProductTexts): string[] {
  const given = [input.name, input.category, input.features, input.specs, input.audience].join("\n");
  const written = [texts.short, texts.standard, texts.detailed, ...texts.highlights, ...texts.sellingPoints].join("\n");
  const known = flat(given);
  const claims = [...written.matchAll(CLAIMS)].map(([word]) => word.toLowerCase()).filter((word) => !known.includes(flat(word)));
  return [...new Set([...claims, ...findAdditions(given, written)])];
}
