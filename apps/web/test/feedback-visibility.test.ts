import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldShowGlobalFeedback } from "../src/app/feedback-visibility";

describe("shouldShowGlobalFeedback", () => {
  it("shows on normal app and submit/result paths", () => {
    for (const pathname of [
      "/questions",
      "/submit/abc",
      "/results",
      "/tracking",
      "/full-test/results",
    ]) {
      assert.equal(
        shouldShowGlobalFeedback({ pathname, hasFullTestQuestions: true }),
        true,
        pathname,
      );
    }
  });

  it("hides only on active full-test session route", () => {
    assert.equal(
      shouldShowGlobalFeedback({ pathname: "/full-test", hasFullTestQuestions: true }),
      false,
    );
    assert.equal(
      shouldShowGlobalFeedback({ pathname: "/full-test", hasFullTestQuestions: false }),
      true,
    );
  });
});
