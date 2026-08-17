import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { AdminWritingQuestionResponse } from "@writebuddy/contracts";
import {
  buildPublishWarningMessage,
  missingSurfaceKinds,
  shouldShowRegenerateButton,
} from "./admin-question-surface-flags";

function question(overrides: Partial<AdminWritingQuestionResponse> = {}): AdminWritingQuestionResponse {
  return {
    id: "q1",
    task: "task2",
    type: "opinion",
    title: "T",
    prompt: "P",
    tags: [],
    status: "draft",
    createdAt: "2026-08-17T00:00:00.000Z",
    updatedAt: "2026-08-17T00:00:00.000Z",
    hasWritingGuide: true,
    hasCollocations: true,
    hasSampleEssay: true,
    ...overrides,
  };
}

describe("missingSurfaceKinds / publish warning", () => {
  it("lists only cold surfaces", () => {
    assert.deepEqual(
      missingSurfaceKinds(question({ hasWritingGuide: false, hasSampleEssay: false })),
      ["writing-guide", "sample-essay"],
    );
  });

  it("warns only when publishing a draft that is missing surfaces", () => {
    assert.equal(buildPublishWarningMessage(question()), null);
    assert.match(
      buildPublishWarningMessage(question({ hasCollocations: false })) ?? "",
      /Collocations/,
    );
    assert.equal(
      buildPublishWarningMessage(question({ status: "published", hasWritingGuide: false })),
      null,
    );
  });
});

describe("shouldShowRegenerateButton", () => {
  it("shows G/C on empty or stale, hides current", () => {
    assert.equal(shouldShowRegenerateButton("writing-guide", { empty: true }), true);
    assert.equal(shouldShowRegenerateButton("writing-guide", { empty: false, validity: "stale" }), true);
    assert.equal(shouldShowRegenerateButton("collocations", { empty: false, validity: "current" }), false);
    assert.equal(shouldShowRegenerateButton("collocations", { empty: false, validity: "legacy" }), false);
  });

  it("shows essay on empty, stale, or legacy", () => {
    assert.equal(shouldShowRegenerateButton("sample-essay", { empty: true }), true);
    assert.equal(shouldShowRegenerateButton("sample-essay", { empty: false, validity: "stale" }), true);
    assert.equal(shouldShowRegenerateButton("sample-essay", { empty: false, validity: "legacy" }), true);
    assert.equal(shouldShowRegenerateButton("sample-essay", { empty: false, validity: "current" }), false);
  });
});
