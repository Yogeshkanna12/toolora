import { expect, test } from "@playwright/test";
import { compareAnswers, outOfReach, SURE } from "../src/features/assistant/explain";
import { accept, applyRules, describe, explainChanges, keepChoices } from "../src/features/assistant/proofread";
import { isLooping } from "../src/lib/ai/text/writer";
import { compare, countWords, findAdditions, findLosses, isAction, likeness, pickKeySentences, splitSentences, toSentences } from "../src/features/assistant/text";

test("sentences end where they end, not at Dr. or 3.5", () => {
  expect(splitSentences("Dr. Lee paid 3.5 dollars. She left!")).toHaveLength(2);
  expect(splitSentences("今日は晴れです。明日は雨です。", "ja")).toHaveLength(2);
  expect(countWords("One two, three.")).toBe(3);
  expect(countWords("  ")).toBe(0);
});

test("comparing two texts gives both back exactly", () => {
  const [before, after] = ["I has a  apple.\n\nBye", "I have an apple.\n\nBye now"];
  const pieces = compare(before, after);
  expect(pieces.filter((piece) => piece.kind !== "added").map((piece) => piece.text).join("")).toBe(before);
  expect(pieces.filter((piece) => piece.kind !== "removed").map((piece) => piece.text).join("")).toBe(after);
  expect(likeness("a b c", "a b c")).toBe(1);
  expect(likeness("a b c", "x y z")).toBe(0);
});

test("invented and lost facts are found", () => {
  expect(findAdditions("Send 40 euros to Maria.", "Maria gets 40 euros.")).toEqual([]);
  expect(findAdditions("Send 40 euros to Maria.", "Send 55 euros to Maria.").join()).toContain("55");
  expect(findLosses("Order 4471 is for Maria.", "The order is for Maria.").join()).toContain("4471");
});

test("tasks are told from decisions and questions", () => {
  expect(isAction("Please send the report by Friday.")).toBe(true);
  expect(isAction("The group agreed to open the field in April.")).toBe(false);
  expect(isAction("Could you please come?")).toBe(false);
});

test("key sentences stay in reading order", () => {
  const sentences = toSentences("The garden grew this year. It rained. The garden has 46 members and a waiting list. Members of the garden pay 20 euros. Lunch was good.");
  const chosen = pickKeySentences(sentences, (list) => list.length >= 3);
  expect(chosen).toEqual([...chosen].sort((a, b) => a - b));
  expect(chosen).toHaveLength(3);
});

test("a correction may not lose a word or the comma of a greeting", () => {
  expect(keepChoices("I tryed to call you're shop twice.", "I tried to call you twice.", "us")).toContain("shop");
  expect(keepChoices("He have went home.", "He has gone home.", "us")).toBe("He has gone home.");
  expect(accept("Hello Mr Ahmed,", "Hello Mr. Ahmed.", "us")).toBe("Hello Mr. Ahmed,");
  expect(accept("Hello Mr Ahmed,", "Hello Mr. Ahmed.", "uk")).toBe("Hello Mr Ahmed,");
  expect(accept("She dont like it.", "The weather is nice in Spain today.")).toBeNull();
});

test("changes come with a reason", () => {
  expect(describe("", ",").why).toBe("A comma was missing here.");
  expect(explainChanges("I like apples but he does not.", "I like apples, but he does not.", [])[0]).toMatchObject({ kind: "Punctuation", before: "apples", after: "apples," });
  expect(explainChanges("I recieved the the parcel.", "I received the parcel.", []).map(({ before, after }) => [before, after])).toEqual([["recieved", "received"], ["the", ""]]);
  expect(explainChanges("Same.", "Same.", [])).toEqual([]);
  expect(applyRules("Same.", [], true)).toBe("Same.");
});

test("a model that is stuck is noticed, ordinary lists are not", () => {
  expect(isLooping("1. The. The. The. The. The. The. The. The. The. The. The. The. The.")).toBe(true);
  expect(isLooping("go to the shop and then ".repeat(9))).toBe(true);
  expect(isLooping("- Leila asks the council by 14 February.\n- Daniel compares prices for the tanks.\n- Everyone sends their plot size to Leila.")).toBe(false);
  expect(isLooping("Very, very good.")).toBe(false);
});

test("answers that differ show that the model does not know", () => {
  const sure = compareAnswers("Why is the sea salty?", ["Rivers carry minerals from rocks into the ocean.", "Rivers wash minerals out of rocks into the ocean.", "Minerals from rocks are carried by rivers to the ocean."]);
  expect(sure.agreement).toBeGreaterThan(SURE);
  expect(sure.best).toContain("minerals");
  expect(compareAnswers("Who was Zorb?", ["A Dutch painter of ships.", "An inventor from Ohio.", "The king of a small island."]).agreement).toBeLessThan(SURE);
  expect(outOfReach("Who won the 2031 World Cup?")).toBeTruthy();
  expect(outOfReach("How do plants make food?")).toBeNull();
});
