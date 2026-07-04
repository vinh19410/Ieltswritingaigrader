import assert from "node:assert/strict";
import { test } from "node:test";
import { getMatchedInlineErrorItems, groupMatchedItemsByCriterion } from "../src/app/components/grading-results-inline-error-items.ts";

// criterion field is present on new AI responses; absent on legacy saved results
const matchedItem = {
  id: "essay-annotation-0-0",
  category: "Grammar",
  categoryIndex: 0,
  exampleIndex: 0,
  text: "she go",
  correction: "she goes",
  explanation: "Subject-verb agreement.",
  matched: true,
  criterion: "grammaticalRange" as const,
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

test("groups matched items by criterion", () => {
  const items = [
    { ...matchedItem, id: "essay-annotation-0-0", criterion: "grammaticalRange" as const },
    { ...matchedItem, id: "essay-annotation-1-0", criterion: "lexicalResource" as const },
    { ...matchedItem, id: "essay-annotation-1-1", criterion: "grammaticalRange" as const },
  ];
  const model = { segments: [], items, matchedCount: 3, unmatchedCount: 0 };
  const groups = groupMatchedItemsByCriterion(model);

  assert.equal(groups.grammaticalRange.length, 2);
  assert.equal(groups.lexicalResource.length, 1);
  assert.equal(groups.taskResponse.length, 0);
  assert.equal(groups.coherenceCohesion.length, 0);
});

test("puts matched items without criterion into uncategorized bucket", () => {
  const legacyItem = { ...matchedItem, id: "essay-annotation-0-0", criterion: undefined }; // no criterion field
  const model = { segments: [], items: [legacyItem], matchedCount: 1, unmatchedCount: 0 };
  const groups = groupMatchedItemsByCriterion(model);

  assert.equal(groups.uncategorized.length, 1);
  assert.equal(groups.grammaticalRange.length, 0);
});

test("excludes unmatched items from criterion groups", () => {
  const items = [
    { ...matchedItem, id: "essay-annotation-0-0", criterion: "grammaticalRange" as const },
    { ...unmatchedItem, id: "essay-annotation-0-1", criterion: "lexicalResource" as const },
  ];
  const model = { segments: [], items, matchedCount: 1, unmatchedCount: 1 };
  const groups = groupMatchedItemsByCriterion(model);

  assert.equal(groups.grammaticalRange.length, 1);
  assert.equal(groups.lexicalResource.length, 0);
});
