import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createFeedbackRequestSchema } from "@writebuddy/contracts";
import {
  buildFeedbackContext,
  opaqueId,
  type BuildFeedbackContextInput,
} from "../src/app/feedback-context.ts";

const base: Omit<BuildFeedbackContextInput, "pathname"> = {
  locale: "vi",
  appVersion: "1.0.0",
  hasGradingResult: false,
  gradingSubmissionId: null,
  selectedQuestionId: "stale-bank",
  fullTestSessionId: "ft-leftover",
  task1QuestionId: "t1-leftover",
  task2QuestionId: "t2-leftover",
};

function ctx(pathname: string, overrides: Partial<BuildFeedbackContextInput> = {}) {
  return buildFeedbackContext({ ...base, pathname, ...overrides });
}

function assertNoNullValues(value: unknown) {
  assert.equal(JSON.stringify(value).includes(":null"), false);
}

describe("feedback context helper", () => {
  it("opaqueId omits null, empty, non-string, and >64 values", () => {
    assert.equal(opaqueId(null), undefined);
    assert.equal(opaqueId(undefined), undefined);
    assert.equal(opaqueId(""), undefined);
    assert.equal(opaqueId("   "), undefined);
    assert.equal(opaqueId(42), undefined);
    assert.equal(opaqueId("x".repeat(65)), undefined);
    assert.equal(opaqueId("abc"), "abc");
  });

  it("covers ownership matrix rows", () => {
    assert.deepEqual(ctx("/questions"), {
      path: "/questions",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "questions",
    });

    assert.deepEqual(ctx("/questions", { questionsTab: "custom" }), {
      path: "/questions",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "custom",
      questionId: "custom",
    });

    assert.deepEqual(ctx("/questions", { questionsTab: "full-test" }), {
      path: "/questions",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "full_test_picker",
    });

    assert.deepEqual(ctx("/submit/abc"), {
      path: "/submit/abc",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "submit",
      questionId: "abc",
    });

    assert.deepEqual(ctx("/submit/custom"), {
      path: "/submit/custom",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "submit",
      questionId: "custom",
    });

    assert.deepEqual(ctx("/submit/fallback-task1-housing"), {
      path: "/submit/fallback-task1-housing",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "submit",
      questionId: "fallback-task1-housing",
    });

    assert.deepEqual(ctx("/submit/abc/"), {
      path: "/submit/abc",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "submit",
      questionId: "abc",
    });

    assert.deepEqual(
      ctx("/results", {
        hasGradingResult: true,
        gradingSubmissionId: "sid-1",
        selectedQuestionId: "q-1",
      }),
      {
        path: "/results",
        locale: "vi",
        appVersion: "1.0.0",
        screen: "results",
        questionId: "q-1",
        submissionId: "sid-1",
      },
    );

    assert.deepEqual(
      ctx("/results", {
        hasGradingResult: true,
        gradingSubmissionId: null,
        selectedQuestionId: "q-1",
      }),
      {
        path: "/results",
        locale: "vi",
        appVersion: "1.0.0",
        screen: "results",
        questionId: "q-1",
      },
    );

    assert.deepEqual(ctx("/results", { hasGradingResult: false }), {
      path: "/results",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "results",
    });

    assert.deepEqual(ctx("/submissions"), {
      path: "/submissions",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "submissions",
    });

    assert.deepEqual(ctx("/submissions/sid"), {
      path: "/submissions/sid",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "submissions",
      submissionId: "sid",
    });

    assert.deepEqual(
      ctx("/full-test/results", {
        fullTestSessionId: "ft-1",
        task1QuestionId: "t1",
        task2QuestionId: "t2",
      }),
      {
        path: "/full-test/results",
        locale: "vi",
        appVersion: "1.0.0",
        screen: "full_test_results",
        fullTestSessionId: "ft-1",
        task1QuestionId: "t1",
        task2QuestionId: "t2",
      },
    );

    assert.deepEqual(
      ctx("/full-test/results", {
        fullTestSessionId: null,
        task1QuestionId: null,
        task2QuestionId: null,
      }),
      {
        path: "/full-test/results",
        locale: "vi",
        appVersion: "1.0.0",
        screen: "full_test_results",
      },
    );

    for (const pathname of [
      "/tracking",
      "/profile",
      "/leaderboard",
      "/plans",
      "/checkout",
      "/full-test",
    ]) {
      assert.deepEqual(ctx(pathname), {
        path: pathname,
        locale: "vi",
        appVersion: "1.0.0",
        screen: "other",
      });
    }
  });

  it("default-denies leftover full-test ids on submit and submissions detail", () => {
    for (const pathname of ["/submit/abc", "/submissions/sid"]) {
      const result = ctx(pathname);
      assert.equal("fullTestSessionId" in result, false);
      assert.equal("task1QuestionId" in result, false);
      assert.equal("task2QuestionId" in result, false);
    }
  });

  it("does not attach bank id on custom tab", () => {
    const result = ctx("/questions", {
      questionsTab: "custom",
      selectedQuestionId: "bank-id-should-not-leak",
    });
    assert.equal(result.questionId, "custom");
  });

  it("handles trailing slash and malformed decode without throwing", () => {
    assert.deepEqual(ctx("/results/"), {
      path: "/results",
      locale: "vi",
      appVersion: "1.0.0",
      screen: "results",
    });
    const malformed = ctx("/submit/%");
    assert.equal("questionId" in malformed, false);
    assert.equal(malformed.screen, "submit");
  });

  it("omits oversize url ids and parses through createFeedbackRequestSchema", () => {
    const longId = "a".repeat(65);
    const result = ctx(`/submit/${longId}`);
    assert.equal("questionId" in result, false);
    createFeedbackRequestSchema.parse({
      type: "bug",
      message: "Valid length message for schema parse.",
      context: result,
    });
  });

  it("returns no null values and no banned keys", () => {
    const result = ctx("/results", {
      hasGradingResult: true,
      gradingSubmissionId: "sid",
      selectedQuestionId: "q",
    });
    assertNoNullValues(result);
    for (const banned of [
      "prompt",
      "title",
      "essay",
      "questionTitle",
      "tab",
      "revise",
      "search",
      "query",
      "hash",
      "shareToken",
    ]) {
      assert.equal(banned in result, false);
    }
  });
});
