import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { FullTestDisplayResult } from "../app-flow-store";
import { getFullTestTaskBand, isNoResponseResult } from "./full-test-result-display";

describe("Full Test result display", () => {
  it("maps no response to band 0 without treating a graded result as no response", () => {
    const noResponse = { status: "no_response" } as FullTestDisplayResult;
    const graded = { overallBand: 6.5 } as FullTestDisplayResult;

    assert.equal(isNoResponseResult(noResponse), true);
    assert.equal(getFullTestTaskBand(noResponse), 0);
    assert.equal(isNoResponseResult(graded), false);
    assert.equal(getFullTestTaskBand(graded), 6.5);
    assert.equal(getFullTestTaskBand(null), null);
  });
});
