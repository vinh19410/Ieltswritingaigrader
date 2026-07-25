import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GradingResult, FullTestNoResponseDisplayResult } from "../app-flow-store";
import {
  isFullTestSettled,
  resolveFullTestOverallBand,
  resolveFullTestSubmissionId,
  shouldAutoSendGradingEmail,
  shouldShowAutoEmailPrompt,
} from "./grading-auto-email-visibility";

function gradedResult(overrides: Partial<GradingResult> = {}): GradingResult {
  return {
    submissionId: "submission-1",
    overallBand: 6.5,
    taskResponse: { band: 6, description: "", strengths: [], weaknesses: [], suggestions: [] },
    coherenceCohesion: { band: 6, description: "", strengths: [], weaknesses: [], suggestions: [] },
    lexicalResource: { band: 7, description: "", strengths: [], weaknesses: [], suggestions: [] },
    grammaticalRange: { band: 7, description: "", strengths: [], weaknesses: [], suggestions: [] },
    errors: [],
    wordCount: 260,
    ...overrides,
  };
}

const NO_RESPONSE: FullTestNoResponseDisplayResult = {
  status: "no_response",
  overallBand: 0,
  taskResponse: { band: 0, description: "", strengths: [], weaknesses: [], suggestions: [] },
  coherenceCohesion: { band: 0, description: "", strengths: [], weaknesses: [], suggestions: [] },
  lexicalResource: { band: 0, description: "", strengths: [], weaknesses: [], suggestions: [] },
  grammaticalRange: { band: 0, description: "", strengths: [], weaknesses: [], suggestions: [] },
  errors: [],
  wordCount: 0,
};

describe("resolveFullTestSubmissionId", () => {
  it("prefers task1's submissionId when both tasks are graded", () => {
    const task1 = gradedResult({ submissionId: "sub-task1" });
    const task2 = gradedResult({ submissionId: "sub-task2" });
    assert.equal(resolveFullTestSubmissionId(task1, task2), "sub-task1");
  });

  it("falls back to task2 when task1 is unavailable", () => {
    const task2 = gradedResult({ submissionId: "sub-task2" });
    assert.equal(resolveFullTestSubmissionId(null, task2), "sub-task2");
  });

  it("returns undefined when neither task is graded", () => {
    assert.equal(resolveFullTestSubmissionId(NO_RESPONSE, null), undefined);
  });
});

describe("resolveFullTestOverallBand", () => {
  it("averages both task bands (Task 2 double-weighted) when both are graded", () => {
    const task1 = gradedResult({ overallBand: 6 });
    const task2 = gradedResult({ overallBand: 7 });
    // (6 + 2*7) / 3 = 6.67 -> rounds to nearest 0.5
    assert.equal(resolveFullTestOverallBand(task1, task2), 6.5);
  });

  it("returns the single available task band when the other is missing", () => {
    const task1 = gradedResult({ overallBand: 6 });
    assert.equal(resolveFullTestOverallBand(task1, null), 6);
  });
});

describe("isFullTestSettled", () => {
  it("is false until both tasks have a result", () => {
    const task1 = gradedResult();
    assert.equal(isFullTestSettled(task1, null), false);
  });

  it("is true once both tasks are present, even if one is no-response", () => {
    const task1 = gradedResult();
    assert.equal(isFullTestSettled(task1, NO_RESPONSE), true);
  });

  it("is false when both tasks are no-response (nothing exportable)", () => {
    assert.equal(isFullTestSettled(NO_RESPONSE, NO_RESPONSE), false);
  });
});

describe("shouldShowAutoEmailPrompt", () => {
  const base = {
    readOnly: false,
    isSignedIn: true,
    hasExportableContent: true,
    submissionId: "submission-1",
    promptSeen: false,
  };

  it("shows when signed-in owner has exportable content and has not decided yet", () => {
    assert.equal(shouldShowAutoEmailPrompt(base), true);
  });

  it("hides once promptSeen is true", () => {
    assert.equal(shouldShowAutoEmailPrompt({ ...base, promptSeen: true }), false);
  });

  it("hides while promptSeen is still loading (undefined) to avoid a flash", () => {
    assert.equal(shouldShowAutoEmailPrompt({ ...base, promptSeen: undefined }), false);
  });

  it("hides for read-only / shared views", () => {
    assert.equal(shouldShowAutoEmailPrompt({ ...base, readOnly: true }), false);
  });

  it("hides for signed-out guests", () => {
    assert.equal(shouldShowAutoEmailPrompt({ ...base, isSignedIn: false }), false);
  });

  it("hides without a submissionId", () => {
    assert.equal(shouldShowAutoEmailPrompt({ ...base, submissionId: undefined }), false);
  });
});

describe("shouldAutoSendGradingEmail", () => {
  const base = {
    emailGradingPdfEnabled: true,
    submissionId: "submission-1",
    readyToSend: true,
    alreadyAttempted: false,
  };

  it("sends when opted in, ready, and not yet attempted", () => {
    assert.equal(shouldAutoSendGradingEmail(base), true);
  });

  it("never sends for default (opted-out) users", () => {
    assert.equal(shouldAutoSendGradingEmail({ ...base, emailGradingPdfEnabled: false }), false);
  });

  it("never sends while settings are still loading (undefined)", () => {
    assert.equal(shouldAutoSendGradingEmail({ ...base, emailGradingPdfEnabled: undefined }), false);
  });

  it("does not send twice for the same submission (client-side dedupe)", () => {
    assert.equal(shouldAutoSendGradingEmail({ ...base, alreadyAttempted: true }), false);
  });

  it("waits until content is ready (e.g. Full Test not yet settled)", () => {
    assert.equal(shouldAutoSendGradingEmail({ ...base, readyToSend: false }), false);
  });
});
