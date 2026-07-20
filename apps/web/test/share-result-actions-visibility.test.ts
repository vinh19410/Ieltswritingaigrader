import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  canShareSubmission,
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
