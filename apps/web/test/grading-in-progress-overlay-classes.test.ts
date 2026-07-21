import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { getGradingInProgressOverlayPositionClass } from "../src/app/components/grading-in-progress-overlay.tsx";

describe("grading in progress overlay positioning", () => {
  it("uses absolute inset for container mode by default", () => {
    const classes = getGradingInProgressOverlayPositionClass();
    assert.match(classes, /\babsolute\b/);
    assert.match(classes, /\binset-0\b/);
    assert.doesNotMatch(classes, /\bfixed\b/);
  });

  it("uses fixed inset for full-page mode", () => {
    const classes = getGradingInProgressOverlayPositionClass(true);
    assert.match(classes, /\bfixed\b/);
    assert.match(classes, /\binset-0\b/);
    assert.match(classes, /\bz-50\b/);
    assert.doesNotMatch(classes, /\babsolute\b/);
  });
});
