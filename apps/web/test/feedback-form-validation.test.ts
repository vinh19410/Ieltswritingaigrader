import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFeedbackRequestSchema } from "@writebuddy/contracts";
import { isFeedbackFormValid } from "../src/app/feedback-form-validation";

describe("isFeedbackFormValid", () => {
  it("mirrors contract rules for type + message length", () => {
    assert.equal(isFeedbackFormValid({ type: "bug", message: "short" }), false);
    assert.equal(
      isFeedbackFormValid({
        type: "bug",
        message: "Long enough product feedback message.",
      }),
      true,
    );
    assert.equal(
      isFeedbackFormValid({
        type: "billing" as "bug",
        message: "Long enough product feedback message.",
      }),
      false,
    );
  });

  it("stays aligned with createFeedbackRequestSchema", () => {
    const valid = { type: "improvement" as const, message: "Please improve the leaderboard filters." };
    assert.equal(isFeedbackFormValid(valid), true);
    assert.equal(createFeedbackRequestSchema.safeParse(valid).success, true);
  });
});
