import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

// Presentational contract of the paragraph-feedback section plus a source
// composition guard that GradingResults actually wires it in. GradingResults
// itself is not statically rendered here (heavy hook/context deps); the section
// is the honest seam for the surfaced-vs-hidden behaviour.

const feedback = [
  {
    paragraph: "overview",
    quote: "Football and horse riding attract the most viewers.",
    comment: "COMMENT_MARKER: overview foregrounds the salient categories well.",
    rewrite: "REWRITE_MARKER: Overall, watching is preferred to participating for most sports.",
  },
];

describe("GradingParagraphFeedbackSection", () => {
  it("renders comment and rewrite when feedback is present", async () => {
    Object.assign(globalThis, { React });
    const { GradingParagraphFeedbackSection } = await import(
      "../src/app/components/grading-paragraph-feedback-section.tsx"
    );
    const html = renderToStaticMarkup(
      <GradingParagraphFeedbackSection feedback={feedback} />,
    );
    assert.match(html, /Phân tích từng đoạn văn/u);
    assert.match(html, /COMMENT_MARKER/u);
    assert.match(html, /REWRITE_MARKER/u);
  });

  it("renders nothing when feedback is empty (null-guard)", async () => {
    Object.assign(globalThis, { React });
    const { GradingParagraphFeedbackSection } = await import(
      "../src/app/components/grading-paragraph-feedback-section.tsx"
    );
    assert.equal(renderToStaticMarkup(<GradingParagraphFeedbackSection feedback={[]} />), "");
  });
});

describe("GradingResults composition", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../src/app/components/GradingResults.tsx", import.meta.url)),
    "utf8",
  );

  it("imports the paragraph-feedback section and gates it behind task !== task2", () => {
    assert.match(source, /import \{ GradingParagraphFeedbackSection \} from "\.\/grading-paragraph-feedback-section"/u);
    // The section must be hidden for Task 2 across every surface that renders
    // results (live, submission detail, shared view, Full Test panels). Gating on
    // question?.task fail-open covers unknown/missing question context, while
    // historical Task 2 docs that still carry paragraphFeedback are hidden too.
    assert.match(source, /question\?\.task !== "task2"/u);
    assert.match(source, /<GradingParagraphFeedbackSection feedback=\{result\.paragraphFeedback\}/u);
  });

  it("does not surface subCriteria as a new UI block in this composition", () => {
    // subCriteria (0-10) intentionally not surfaced by this change.
    assert.doesNotMatch(source, /subCriteria/u);
  });
});
