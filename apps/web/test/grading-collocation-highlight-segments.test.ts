import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { createCollocationHighlightSegments } from "../src/app/components/grading-collocation-highlight-segments.ts";
import type { ImprovedEssayCollocation } from "@writebuddy/contracts";

const col = (phrase: string): ImprovedEssayCollocation => ({
  phrase,
  phonetic: "/test/",
  meaningVi: "test",
});

describe("createCollocationHighlightSegments", () => {
  it("returns plain text when no collocations", () => {
    const result = createCollocationHighlightSegments("hello world", []);
    assert.deepEqual(result, [{ kind: "text", text: "hello world" }]);
  });

  it("returns plain text when essay is empty", () => {
    const result = createCollocationHighlightSegments("", [col("test")]);
    assert.deepEqual(result, [{ kind: "text", text: "" }]);
  });

  it("highlights a single match", () => {
    const result = createCollocationHighlightSegments(
      "The economic growth is rapid.",
      [col("economic growth")],
    );
    assert.equal(result.length, 3);
    assert.deepEqual(result[0], { kind: "text", text: "The " });
    assert.deepEqual(result[1], { kind: "highlight", text: "economic growth", phrase: "economic growth" });
    assert.deepEqual(result[2], { kind: "text", text: " is rapid." });
  });

  it("matches case-insensitively but preserves original casing in output", () => {
    const result = createCollocationHighlightSegments(
      "Economic Growth drives prosperity.",
      [col("economic growth")],
    );
    const highlighted = result.find((s) => s.kind === "highlight");
    assert.ok(highlighted);
    assert.equal(highlighted.text, "Economic Growth");
  });

  it("longer phrase wins over shorter overlapping phrase", () => {
    const result = createCollocationHighlightSegments(
      "rapid economic growth",
      [col("economic"), col("economic growth")],
    );
    const highlights = result.filter((s) => s.kind === "highlight");
    assert.equal(highlights.length, 1);
    assert.equal(highlights[0].text, "economic growth");
  });

  it("handles phrase not found in essay", () => {
    const result = createCollocationHighlightSegments(
      "Hello world.",
      [col("missing phrase")],
    );
    assert.deepEqual(result, [{ kind: "text", text: "Hello world." }]);
  });

  it("handles multiple non-overlapping matches", () => {
    const essay = "rapid growth and steady progress";
    const result = createCollocationHighlightSegments(essay, [
      col("rapid growth"),
      col("steady progress"),
    ]);
    const highlights = result.filter((s) => s.kind === "highlight");
    assert.equal(highlights.length, 2);
    assert.equal(highlights[0].text, "rapid growth");
    assert.equal(highlights[1].text, "steady progress");
  });

  it("handles phrase at start and end of essay", () => {
    const result = createCollocationHighlightSegments(
      "rapid growth occurs here too rapid growth",
      [col("rapid growth")],
    );
    const highlights = result.filter((s) => s.kind === "highlight");
    assert.equal(highlights.length, 2);
  });

  it("does not duplicate coverage when same phrase appears twice", () => {
    const result = createCollocationHighlightSegments(
      "growth and growth",
      [col("growth")],
    );
    const highlights = result.filter((s) => s.kind === "highlight");
    assert.equal(highlights.length, 2);
    const texts = result.filter((s) => s.kind === "text").map((s) => s.text);
    assert.deepEqual(texts, [" and "]);
  });

  it("accepts phrase-only collocation shapes (sample essay highlight input)", () => {
    // The sample-essay highlight path feeds { phrase } items straight from
    // the collocation endpoint, which carries no phonetic/meaningVi fields.
    const result = createCollocationHighlightSegments(
      "The economic growth is rapid.",
      [{ phrase: "economic growth" }],
    );
    const highlighted = result.find((s) => s.kind === "highlight");
    assert.ok(highlighted);
    assert.equal(highlighted.text, "economic growth");
  });
});
