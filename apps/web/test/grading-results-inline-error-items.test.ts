import assert from "node:assert/strict";
import { test } from "node:test";
import { getMatchedInlineErrorItems } from "../src/app/components/grading-results-inline-error-items.ts";

const matchedItem = {
  id: "essay-annotation-0-0",
  category: "Grammar",
  categoryIndex: 0,
  exampleIndex: 0,
  text: "she go",
  correction: "she goes",
  explanation: "Subject-verb agreement.",
  matched: true,
};

const unmatchedItem = {
  id: "essay-annotation-0-1",
  category: "Grammar",
  categoryIndex: 0,
  exampleIndex: 1,
  text: "missing quote",
  correction: "correct quote",
  explanation: "This example cannot be located.",
  matched: false,
};

test("returns no inline error items when essay annotations are unavailable", () => {
  assert.deepEqual(getMatchedInlineErrorItems(null), []);
  assert.deepEqual(getMatchedInlineErrorItems(undefined), []);
});

test("keeps only essay-matched inline error items", () => {
  const items = getMatchedInlineErrorItems({
    segments: [],
    items: [matchedItem, unmatchedItem],
    matchedCount: 1,
    unmatchedCount: 1,
  });

  assert.deepEqual(items, [matchedItem]);
  assert.ok(items.every((item) => item.matched));
});

test("preserves matched annotation ids for click-to-scroll targets", () => {
  const [item] = getMatchedInlineErrorItems({
    segments: [
      {
        kind: "annotation",
        id: matchedItem.id,
        content: matchedItem.text,
        correction: matchedItem.correction,
        explanation: matchedItem.explanation,
      },
    ],
    items: [matchedItem],
    matchedCount: 1,
    unmatchedCount: 0,
  });

  assert.equal(item?.id, "essay-annotation-0-0");
});
