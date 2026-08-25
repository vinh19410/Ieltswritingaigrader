import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeGradingProgress,
  computeIsOverdue,
  computePhaseIndex,
  DEFAULT_GRADING_OVERDUE_MS,
  DEFAULT_REWRITE_OVERDUE_MS,
  getProgressTickMs,
  GRADING_PHASE_KEYS,
  REDUCED_MOTION_TICK_MS,
  snapshotGradingProgressPhases,
} from "../src/app/components/use-grading-progress-phases.ts";

describe("computeGradingProgress", () => {
  it("starts at 0 and follows 92 * (1 - exp(-elapsed/12))", () => {
    assert.equal(computeGradingProgress(0), 0);
    assert.ok(Math.abs(computeGradingProgress(5) - 92 * (1 - Math.exp(-5 / 12))) < 1e-9);
    assert.ok(computeGradingProgress(5) > 30);
    assert.ok(computeGradingProgress(5) < 33);
  });

  it("approaches but never exceeds 92", () => {
    assert.ok(computeGradingProgress(12) < 92);
    assert.ok(computeGradingProgress(60) < 92);
    assert.ok(computeGradingProgress(10_000) <= 92);
    assert.ok(computeGradingProgress(10_000) > 91.9);
  });
});

describe("computePhaseIndex", () => {
  it("advances one phase every 7 seconds and clamps to the last key", () => {
    const count = GRADING_PHASE_KEYS.length;
    assert.equal(computePhaseIndex(0, count), 0);
    assert.equal(computePhaseIndex(6.999, count), 0);
    assert.equal(computePhaseIndex(7, count), 1);
    assert.equal(computePhaseIndex(14, count), 2);
    assert.equal(computePhaseIndex(21, count), 3);
    assert.equal(computePhaseIndex(28, count), 3);
  });
});

describe("computeIsOverdue", () => {
  it("is overdue only after the threshold, not at it", () => {
    assert.equal(computeIsOverdue(DEFAULT_GRADING_OVERDUE_MS, DEFAULT_GRADING_OVERDUE_MS), false);
    assert.equal(computeIsOverdue(DEFAULT_GRADING_OVERDUE_MS + 1, DEFAULT_GRADING_OVERDUE_MS), true);
    assert.equal(computeIsOverdue(DEFAULT_REWRITE_OVERDUE_MS, DEFAULT_REWRITE_OVERDUE_MS), false);
    assert.equal(computeIsOverdue(DEFAULT_REWRITE_OVERDUE_MS + 1, DEFAULT_REWRITE_OVERDUE_MS), true);
  });
});

describe("getProgressTickMs", () => {
  it("updates every 500ms when reduced motion is preferred", () => {
    assert.equal(getProgressTickMs(true), REDUCED_MOTION_TICK_MS);
    assert.equal(REDUCED_MOTION_TICK_MS, 500);
    assert.ok(getProgressTickMs(false) < REDUCED_MOTION_TICK_MS);
  });
});

describe("snapshotGradingProgressPhases", () => {
  it("maps elapsed time onto progress, phase key, and overdue", () => {
    const startedAt = 1_000_000;
    const early = snapshotGradingProgressPhases(
      startedAt,
      GRADING_PHASE_KEYS,
      DEFAULT_GRADING_OVERDUE_MS,
      startedAt + 8_000,
    );
    assert.equal(early.currentPhase, "taskResponse");
    assert.equal(early.phaseIndex, 1);
    assert.equal(early.isOverdue, false);
    assert.ok(Math.abs(early.progress - computeGradingProgress(8)) < 1e-9);

    const late = snapshotGradingProgressPhases(
      startedAt,
      GRADING_PHASE_KEYS,
      DEFAULT_GRADING_OVERDUE_MS,
      startedAt + 45_001,
    );
    assert.equal(late.isOverdue, true);
    assert.equal(late.currentPhase, "finalizing");
  });
});
