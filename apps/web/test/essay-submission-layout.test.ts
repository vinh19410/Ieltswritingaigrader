import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getEssaySubmissionLayout } from "../src/app/components/essay-submission/essay-submission-layout.ts";

const CASES: Array<{
  name: string;
  width: number;
  isCustomQuestion: boolean;
  showGuide: boolean;
  showCollocations: boolean;
  editor: number;
}> = [
  { name: "below lg", width: 1023, isCustomQuestion: false, showGuide: false, showCollocations: false, editor: 100 },
  { name: "Mini 5 landscape official", width: 1024, isCustomQuestion: false, showGuide: true, showCollocations: true, editor: 56 },
  { name: "Mini 5 custom", width: 1024, isCustomQuestion: true, showGuide: true, showCollocations: false, editor: 78 },
  { name: "Mini 6 landscape official", width: 1133, isCustomQuestion: false, showGuide: true, showCollocations: true, editor: 56 },
  { name: "Air 11 landscape official", width: 1180, isCustomQuestion: false, showGuide: true, showCollocations: true, editor: 56 },
  { name: "Pro 11 landscape official", width: 1194, isCustomQuestion: false, showGuide: true, showCollocations: true, editor: 56 },
  { name: "just below old xl official", width: 1279, isCustomQuestion: false, showGuide: true, showCollocations: true, editor: 56 },
  { name: "old xl official", width: 1280, isCustomQuestion: false, showGuide: true, showCollocations: true, editor: 56 },
  { name: "Pro 13 official", width: 1366, isCustomQuestion: false, showGuide: true, showCollocations: true, editor: 56 },
  { name: "Pro 13 custom", width: 1366, isCustomQuestion: true, showGuide: true, showCollocations: false, editor: 78 },
];

describe("getEssaySubmissionLayout", () => {
  for (const row of CASES) {
    it(`${row.name} (width ${row.width}, custom=${row.isCustomQuestion})`, () => {
      const layout = getEssaySubmissionLayout({
        width: row.width,
        isCustomQuestion: row.isCustomQuestion,
      });
      assert.equal(layout.showGuide, row.showGuide);
      assert.equal(layout.showCollocations, row.showCollocations);
      assert.equal(layout.editorDefaultSize, row.editor);
    });
  }

  it("keeps default sizes summing to 100", () => {
    const three = getEssaySubmissionLayout({ width: 1024, isCustomQuestion: false });
    assert.equal(
      three.guideDefaultSize + three.editorDefaultSize + three.collocationDefaultSize,
      100,
    );
    assert.equal(three.guideDefaultSize, 22);
    assert.equal(three.collocationDefaultSize, 22);

    const guideOnly = getEssaySubmissionLayout({ width: 1024, isCustomQuestion: true });
    assert.equal(guideOnly.guideDefaultSize + guideOnly.editorDefaultSize, 100);
    assert.equal(guideOnly.collocationDefaultSize, 0);

    const editorOnly = getEssaySubmissionLayout({ width: 1023, isCustomQuestion: false });
    assert.equal(editorOnly.editorDefaultSize, 100);
    assert.equal(editorOnly.guideDefaultSize, 0);
    assert.equal(editorOnly.collocationDefaultSize, 0);
  });

  it("does not leave isXl or a 1280 media query in EssaySubmission.tsx", () => {
    const source = readFileSync(new URL("../src/app/components/EssaySubmission.tsx", import.meta.url), "utf8");
    assert.doesNotMatch(source, /\bisXl\b/);
    assert.doesNotMatch(source, /min-width:\s*1280px/);
  });
});
