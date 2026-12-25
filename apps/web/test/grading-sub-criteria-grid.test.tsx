import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { GradingSubCriteriaGrid } from "../src/app/components/grading-sub-criteria-grid.tsx";

(globalThis as { React?: typeof React }).React = React;

describe("GradingSubCriteriaGrid", () => {
  it("clamps subCriteria values > 9 to 9.0", () => {
    const html = renderToStaticMarkup(
      <GradingSubCriteriaGrid subCriteria={{ wordCount: 10 }} />,
    );
    assert.ok(html.includes("9.0"), "should render clamped 9.0");
    assert.ok(!html.includes("10.0"), "should not render raw 10.0");
  });

  it("uses the success colours for clamped 9 (>= 8 threshold)", () => {
    const html = renderToStaticMarkup(
      <GradingSubCriteriaGrid subCriteria={{ wordCount: 10 }} />,
    );
    assert.ok(html.includes("bg-success-soft"), "clamped score should get the success badge");
  });

  it("preserves in-range scores unchanged", () => {
    const html = renderToStaticMarkup(
      <GradingSubCriteriaGrid
        subCriteria={{ relevanceToPrompt: 9, positionClarity: 7, ideaDevelopment: 4 }}
      />,
    );
    assert.ok(html.includes("9.0"));
    assert.ok(html.includes("7.0"));
    assert.ok(html.includes("4.0"));
    assert.ok(!html.includes("10.0"));
  });

  it("renders nothing when subCriteria is empty or undefined", () => {
    assert.equal(renderToStaticMarkup(<GradingSubCriteriaGrid subCriteria={{}} />), "");
    assert.equal(renderToStaticMarkup(<GradingSubCriteriaGrid />), "");
  });

  it("clamps negative and non-finite values to 0", () => {
    const html = renderToStaticMarkup(
      <GradingSubCriteriaGrid subCriteria={{ wordCount: -5, relevanceToPrompt: Number.NaN }} />,
    );
    // Both entries clamp to 0.0 → the badge text appears twice.
    const matches = html.match(/>0\.0</g) ?? [];
    assert.equal(matches.length, 2, "each clamped score renders 0.0");
    assert.ok(!html.includes(">-5"), "no raw negative rendered as score");
    assert.ok(!html.includes("NaN"));
  });
});
