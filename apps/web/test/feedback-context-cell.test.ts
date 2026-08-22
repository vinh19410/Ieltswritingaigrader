import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { feedbackContextChipItems } from "../src/app/components/feedback-context-cell.tsx";

describe("feedback context chips", () => {
  it("returns no chips for legacy path-only context", () => {
    assert.deepEqual(feedbackContextChipItems({ path: "/results" }), []);
  });

  it("maps screen and truncated id labels with full titles", () => {
    const chips = feedbackContextChipItems({
      screen: "results",
      questionId: "custom",
      submissionId: "507f1f77bcf86cd799439011",
      fullTestSessionId: "ft-session-1234567890",
      task1QuestionId: "fallback-task1-housing",
      task2QuestionId: "task2-question-id",
    });

    assert.deepEqual(
      chips.map((chip) => chip.label),
      ["results", "q:custom", "s:507f1f77", "ft:ft-sessi", "t1:fallback", "t2:task2-qu"],
    );
    assert.equal(chips.find((chip) => chip.key === "submissionId")?.title, "507f1f77bcf86cd799439011");
    assert.equal(chips.find((chip) => chip.key === "submissionId")?.submissionId, "507f1f77bcf86cd799439011");
  });

  it("omits missing keys and does not invent questionTitle", () => {
    const chips = feedbackContextChipItems({ screen: "other" });
    assert.deepEqual(chips, [{ key: "screen", label: "other", title: "other" }]);
  });
});
