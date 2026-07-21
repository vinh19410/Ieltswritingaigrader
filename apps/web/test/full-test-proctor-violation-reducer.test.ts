import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  createInitialProctorState,
  reduceProctorEvent,
  type ProctorSignalState,
} from "../src/app/components/full-test-proctor-violation-reducer.ts";

function withFullscreenRequired(state: ProctorSignalState): ProctorSignalState {
  return {
    ...state,
    isFullscreen: true,
    fullscreenNotRequired: false,
  };
}

describe("full-test-proctor-violation-reducer", () => {
  it("counts +1 when visibility becomes false alone", () => {
    const start = withFullscreenRequired(createInitialProctorState(0));
    const result = reduceProctorEvent(start, { type: "visibility", value: false });
    assert.equal(result.justViolated, true);
    assert.equal(result.state.violationCount, 1);
    assert.equal(result.isCompliant, false);
  });

  it("counts +1 when focus becomes false alone", () => {
    const start = withFullscreenRequired(createInitialProctorState(0));
    const result = reduceProctorEvent(start, { type: "focus", value: false });
    assert.equal(result.justViolated, true);
    assert.equal(result.state.violationCount, 1);
  });

  it("counts +1 when fullscreen becomes false while required", () => {
    const start = withFullscreenRequired(createInitialProctorState(0));
    const result = reduceProctorEvent(start, { type: "fullscreen", value: false });
    assert.equal(result.justViolated, true);
    assert.equal(result.state.violationCount, 1);
  });

  it("does not double-count when already non-compliant (visibility then focus)", () => {
    let state = withFullscreenRequired(createInitialProctorState(0));
    let result = reduceProctorEvent(state, { type: "visibility", value: false });
    state = result.state;
    result = reduceProctorEvent(state, { type: "focus", value: false });
    assert.equal(result.justViolated, false);
    assert.equal(result.state.violationCount, 1);
  });

  it("counts second leave after returning to compliant", () => {
    let state = withFullscreenRequired(createInitialProctorState(0));
    state = reduceProctorEvent(state, { type: "visibility", value: false }).state;
    state = reduceProctorEvent(state, { type: "visibility", value: true }).state;
    const result = reduceProctorEvent(state, { type: "visibility", value: false });
    assert.equal(result.justViolated, true);
    assert.equal(result.state.violationCount, 2);
  });

  it("ignores fullscreen exit during teardown", () => {
    let state = withFullscreenRequired(createInitialProctorState(0));
    state = reduceProctorEvent(state, { type: "teardown", value: true }).state;
    const result = reduceProctorEvent(state, { type: "fullscreen", value: false });
    assert.equal(result.justViolated, false);
    assert.equal(result.state.violationCount, 0);
    assert.equal(result.isCompliant, true);
  });

  it("does not count fullscreen false when fullscreenNotRequired", () => {
    let state = createInitialProctorState(0);
    state = reduceProctorEvent(state, { type: "fullscreenNotRequired", value: true }).state;
    const result = reduceProctorEvent(state, { type: "fullscreen", value: false });
    assert.equal(result.justViolated, false);
    assert.equal(result.state.violationCount, 0);
    assert.equal(result.isCompliant, true);
  });

  it("hydrates violation count via setViolationCount", () => {
    const start = withFullscreenRequired(createInitialProctorState(0));
    const result = reduceProctorEvent(start, { type: "setViolationCount", value: 2 });
    assert.equal(result.state.violationCount, 2);
    assert.equal(result.justViolated, false);
  });

  it("reloadPenalty increments once and marks justViolated", () => {
    const start = withFullscreenRequired(createInitialProctorState(1));
    const result = reduceProctorEvent(start, { type: "reloadPenalty" });
    assert.equal(result.state.violationCount, 2);
    assert.equal(result.justViolated, true);
  });

  it("reaches count 3 after three discrete leaves", () => {
    let state = withFullscreenRequired(createInitialProctorState(0));
    for (let i = 0; i < 3; i += 1) {
      state = reduceProctorEvent(state, { type: "visibility", value: false }).state;
      state = reduceProctorEvent(state, { type: "visibility", value: true }).state;
    }
    assert.equal(state.violationCount, 3);
  });
});
