import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";

const SRC = join(import.meta.dirname, "../src");

/** Files that may name colours themselves, and why. */
const EXEMPT: [pattern: RegExp, reason: string][] = [
  [/^app\/components\/maintenance-/, "shown when the app is down; carries its own light and dark colours"],
  [/^app\/components\/meo-cam\.tsx$/, "drawing with fixed brand colours"],
  [/^app\/components\/writebuddy-logo\.tsx$/, "logo with fixed brand colours"],
  [/^app\/components\/grading-band-color\.ts$/, "one scale from red to green for band scores"],
  [/^app\/components\/figma\//, "generated helper"],
];

const PALETTE_CLASS =
  /(?<![\w-])(?:bg|text|border(?:-[xytrblse])?|ring|ring-offset|fill|stroke|from|via|to|divide|outline|decoration|shadow|accent|caret|placeholder)-(?:(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}|white|black)(?![\w-])/g;
const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])/gi;

const COLOUR_FUNCTION = /(?<![a-z\d-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/gi;

/** Charts, question images and the payment QR are drawn on white paper in both themes. */
const WHITE_PAPER = "bg-white";
/** Recharts' own default strokes, matched by attribute so that tokens can replace them. */
const RECHARTS_SELECTOR = /\[stroke='#[0-9a-f]{3}'\]/gi;

function hardcodedColours(source: string): string[] {
  const code = source.replace(RECHARTS_SELECTOR, "");
  return [...code.matchAll(PALETTE_CLASS), ...code.matchAll(HEX), ...code.matchAll(COLOUR_FUNCTION)]
    .map(([match]) => match)
    .filter((match) => match !== WHITE_PAPER);
}

const sources = ["app", "routes"].flatMap((folder) =>
  readdirSync(join(SRC, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
    .map((entry) => relative(SRC, join(entry.parentPath, entry.name)).replaceAll("\\", "/")),
);

describe("colours come from the theme", () => {
  it("scans the app", () => {
    assert.ok(sources.length > 100, `only ${sources.length} files found`);
  });

  it("uses no palette class and no colour value outside the exempt files", () => {
    const found = sources
      .filter((file) => !EXEMPT.some(([pattern]) => pattern.test(file)))
      .flatMap((file) => hardcodedColours(readFileSync(join(SRC, file), "utf8")).map((colour) => `${file}: ${colour}`));
    assert.deepEqual(found, []);
  });

  it("keeps no exemption that is no longer needed", () => {
    for (const [pattern] of EXEMPT) {
      const files = sources.filter((file) => pattern.test(file));
      assert.ok(
        files.some((file) => hardcodedColours(readFileSync(join(SRC, file), "utf8")).length > 0),
        String(pattern),
      );
    }
  });

  it("recognises the colours it is looking for", () => {
    assert.deepEqual(hardcodedColours('"bg-red-50 dark:text-amber-300/40 border-l-sky-500 hover:text-white"'), [
      "bg-red-50", "text-amber-300", "border-l-sky-500", "text-white",
    ]);
    assert.deepEqual(hardcodedColours('fill="#FFF" color: "#1a2b3c"'), ["#FFF", "#1a2b3c"]);
    assert.deepEqual(
      hardcodedColours('"bg-[rgb(15_23_42/0.5)] shadow-[0_0_0_1px_hsl(var(--x))]" color: "RGBA(0, 0, 0, 1)" "oklch(0.7 0.1 50)"'),
      ["rgb(", "hsl(", "RGBA(", "oklch("],
    );
    assert.deepEqual(hardcodedColours("bg-card text-foreground bg-white [stroke='#ccc'] href='/#features'"), []);
  });
});
