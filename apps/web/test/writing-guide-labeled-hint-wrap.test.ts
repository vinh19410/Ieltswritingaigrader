import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

// Source-read contract lock: the guide pane wraps label/hint rows via a named
// container query (`@container/guide`) instead of a fixed-width flex row, so
// narrow iPad 3-col panes stack label above hint instead of clipping. A class
// rename or threshold change here must fail loudly.
const primitivesSource = readFileSync(
  new URL(
    "../src/app/components/essay-submission/writing-guide-section-primitives.tsx",
    import.meta.url,
  ),
  "utf8",
);
const panelSource = readFileSync(
  new URL(
    "../src/app/components/essay-submission/writing-guide-panel.tsx",
    import.meta.url,
  ),
  "utf8",
);

describe("writing-guide labeled-hint wrap (container-query contract)", () => {
  it("LabeledHint stacks by default and rows at >=272px guide-pane width", () => {
    assert.match(primitivesSource, /@min-\[272px\]\/guide:flex-row/);
    assert.match(primitivesSource, /@min-\[272px\]\/guide:w-32/);
    assert.match(primitivesSource, /@min-\[272px\]\/guide:shrink-0/);
  });

  it("LabeledHint text can shrink and wrap inside the flex row", () => {
    assert.match(primitivesSource, /min-w-0 break-words/);
  });

  it("panel owns the @container/guide root on a full-pane wrapper", () => {
    assert.match(panelSource, /@container\/guide h-full/);
  });

  it("IdeaChain rows follow the same stack/row contract with w-16 labels", () => {
    assert.match(panelSource, /@min-\[272px\]\/guide:flex-row/);
    assert.match(panelSource, /@min-\[272px\]\/guide:w-16/);
    assert.match(panelSource, /min-w-0 break-words/);
  });

  it("guide header wraps title and badge instead of overflowing", () => {
    assert.match(panelSource, /flex flex-wrap items-center gap-2/);
  });
});
