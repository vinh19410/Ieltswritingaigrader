import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { SAMPLE_SENTENCE, TARGET_SENTENCE } from "../src/app/learn/content/mark-notes.ts";
import { findCommaSplices, findSentenceMarks, getMarkKinds } from "../src/app/learn/sentence-marks.ts";

const marked = (text: string, isSingleSentence = true) =>
  findSentenceMarks(text, { isSingleSentence }).map(({ start, end, kind }) => [kind, text.slice(start, end)]);

describe("sentence marks", () => {
  it("finds all five habits in the sample sentence, in reading order", () => {
    assert.deepEqual(marked(SAMPLE_SENTENCE), [
      ["nominal", "Many people use"],
      ["splice", ","],
      ["hedge", "is"],
      ["colloc", "very bad"],
      ["extend", "."],
    ]);
  });

  it("has nothing to mark in the target sentence", () => {
    assert.deepEqual(marked(TARGET_SENTENCE), []);
  });

  it("knows a comma splice from a comma that is right", () => {
    for (const sentence of [
      "Although online courses are cheap, many students never finish them.",
      "Many people use cars every day, which makes air pollution worse.",
      "Tuition is expensive, but many families still pay it.",
      "Children, who are vulnerable, need clean air.",
      "Because cars are cheap, people drive to work.",
    ]) assert.deepEqual(findCommaSplices(sentence), [], sentence);

    for (const sentence of [
      "Online courses are flexible, students can learn at any time.",
      "Public transport is cheap, however, many people still drive.",
      "Because fees are high, children cannot go to university, this makes society unfair.",
    ]) assert.equal(findCommaSplices(sentence).length > 0, true, sentence);
  });

  it("marks a paragraph only for what holds in a paragraph", () => {
    const text = "Many people drive to work. This is a big problem. It always harms children.";
    assert.deepEqual(marked(text, false), [["colloc", "big"], ["hedge", "always"]]);
  });

  it("lists each habit once and copes with an empty text", () => {
    assert.deepEqual(getMarkKinds("Cars are bad, trucks are bad, buses are bad.").sort(), ["colloc", "extend", "hedge", "splice"]);
    assert.deepEqual(getMarkKinds("   "), []);
  });
});
