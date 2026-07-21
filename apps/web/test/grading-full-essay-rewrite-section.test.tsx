import assert from "node:assert/strict";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { ImprovedEssayCollocation } from "@writebuddy/contracts";

const paragraphs = [
  "Advertising shapes purchasing decisions when consumers compare brands.",
  "It can build brand loyalty and improve product awareness.",
  "Emotional appeal influences buying habits and wider social trends.",
  "Thoughtful consumption helps people reassess consumer priorities.",
];

describe("HighlightedRewrite", () => {
  it("renders exactly four paragraph elements without visible role headings", async () => {
    Object.assign(globalThis, { React });
    const { HighlightedRewrite } = await import("../src/app/components/grading-highlighted-rewrite.tsx");
    const html = renderToStaticMarkup(
      <HighlightedRewrite
        fullEssayRewrite={paragraphs.join("\n\n")}
        collocations={[collocation("build brand loyalty")]}
      />,
    );

    assert.equal((html.match(/<p\b/gu) ?? []).length, 4);
    assert.match(html, /<mark[^>]*>build brand loyalty<\/mark>/u);
    assert.doesNotMatch(html, />\s*(Introduction|Overview|Body 1|Body 2|Conclusion)\s*</u);
  });
});

function collocation(phrase: string): ImprovedEssayCollocation {
  return {
    phrase,
    phonetic: `/${phrase}/`,
    meaningVi: "nghia ngan",
  };
}
