import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getGradingInProgressOverlayPositionClass } from "../src/app/components/grading-in-progress-overlay.tsx";
describe("grading in progress overlay positioning", () => {
  it("uses absolute inset for container mode by default", () => {
    const classes = getGradingInProgressOverlayPositionClass();
    assert.match(classes, /\babsolute\b/);
    assert.match(classes, /\binset-0\b/);
    assert.doesNotMatch(classes, /\bfixed\b/);
    assert.doesNotMatch(classes, /backdrop-blur/);
  });

  it("uses fixed inset for full-page mode", () => {
    const classes = getGradingInProgressOverlayPositionClass(true);
    assert.match(classes, /\bfixed\b/);
    assert.match(classes, /\binset-0\b/);
    assert.match(classes, /\bz-50\b/);
    assert.doesNotMatch(classes, /\babsolute\b/);
    assert.doesNotMatch(classes, /backdrop-blur/);
  });
});

describe("grading wait UX caller contracts", () => {
  it("locks the essay editor via readOnly and disables sample toggle while grading", () => {
    const source = readFileSync(new URL("../src/app/components/EssaySubmission.tsx", import.meta.url), "utf8");
    assert.match(source, /readOnly=\{isGrading \|\| isSampleMode\}/);
    assert.match(source, /disabled=\{isFetchingSample \|\| isGrading\}/);
    assert.match(source, /GradingResultsSkeleton/);
  });

  it("keeps the full-test editor mounted while submitting", () => {
    const source = readFileSync(new URL("../src/app/components/full-test-session.tsx", import.meta.url), "utf8");
    assert.match(source, /ResizablePanelGroup/);
    assert.doesNotMatch(source, /!isSubmitting && \(\s*\n\s*<ResizablePanelGroup/);
    assert.match(source, /readOnly=\{isSubmitting\}/);
  });

  it("does not use fullPage overlay as a blur blocker on questions", () => {
    const source = readFileSync(new URL("../src/routes/_app/questions.tsx", import.meta.url), "utf8");
    assert.match(source, /GradingInProgressOverlay/);
    assert.doesNotMatch(source, /fullPage/);
  });
});
