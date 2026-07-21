import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canShareSubmission,
  shouldShowOpenSharedSubmissionAction,
  shouldShowResultShareActions,
} from "../src/app/components/share-url-helpers.ts";

describe("result share action visibility", () => {
  it("requires a non-empty submission id for sharing capability", () => {
    assert.equal(canShareSubmission("sub-1"), true);
    assert.equal(canShareSubmission(""), false);
    assert.equal(canShareSubmission(undefined), false);
    assert.equal(canShareSubmission(null), false);
  });

  it("shows share actions only when not readOnly and submission id exists", () => {
    assert.equal(
      shouldShowResultShareActions({ submissionId: "sub-1", readOnly: false }),
      true,
    );
    assert.equal(
      shouldShowResultShareActions({ submissionId: "sub-1" }),
      true,
    );
  });

  it("hides share actions for read-only shared views", () => {
    assert.equal(
      shouldShowResultShareActions({ submissionId: "sub-1", readOnly: true }),
      false,
    );
  });

  it("hides share actions when submission is not saved yet", () => {
    assert.equal(
      shouldShowResultShareActions({ submissionId: undefined, readOnly: false }),
      false,
    );
    assert.equal(
      shouldShowResultShareActions({ submissionId: "", readOnly: false }),
      false,
    );
    assert.equal(
      shouldShowResultShareActions({ readOnly: false }),
      false,
    );
  });
});

describe("open shared submission action visibility", () => {
  it("shows open action when share is enabled with a non-empty token", () => {
    assert.equal(
      shouldShowOpenSharedSubmissionAction({
        enabled: true,
        shareToken: "tok-abc",
      }),
      true,
    );
  });

  it("hides open action when share is disabled or state is incomplete", () => {
    assert.equal(
      shouldShowOpenSharedSubmissionAction({
        enabled: false,
        shareToken: "tok-abc",
      }),
      false,
    );
    assert.equal(
      shouldShowOpenSharedSubmissionAction({
        enabled: true,
        shareToken: null,
      }),
      false,
    );
    assert.equal(
      shouldShowOpenSharedSubmissionAction({
        enabled: true,
        shareToken: undefined,
      }),
      false,
    );
    assert.equal(
      shouldShowOpenSharedSubmissionAction({
        enabled: true,
        shareToken: "",
      }),
      false,
    );
    assert.equal(
      shouldShowOpenSharedSubmissionAction({
        enabled: undefined,
        shareToken: "tok-abc",
      }),
      false,
    );
    assert.equal(shouldShowOpenSharedSubmissionAction({}), false);
  });
});
