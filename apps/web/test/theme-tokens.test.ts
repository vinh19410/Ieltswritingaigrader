import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import vm from "node:vm";
import { SEVERITY_BADGE_CLASS } from "../src/app/components/grading-error-severity.ts";
import { CRITERION_STYLES } from "../src/app/components/grading-inline-error-criterion-styles.ts";
import { THEME_STORAGE_KEY, THEME_TOGGLE_ENABLED } from "../src/app/theme-config.ts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const WEB_DIR = join(import.meta.dirname, "..");
const themeCss = readFileSync(join(WEB_DIR, "src/styles/theme.css"), "utf8");
const fontsCss = readFileSync(join(WEB_DIR, "src/styles/fonts.css"), "utf8");

type Tokens = Map<string, string>;

/** Reads the custom properties of a top-level block that contains no nested rules. */
function readBlock(selector: string): Tokens {
  const start = themeCss.indexOf(`\n${selector} {`);
  assert.notEqual(start, -1, `theme.css has no "${selector}" block`);
  const body = themeCss.slice(themeCss.indexOf("{", start) + 1, themeCss.indexOf("}", start));
  return new Map([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((match) => [match[1]!, match[2]!.trim()]));
}

const light = readBlock(":root");
const dark = readBlock(".dark");
const exposed = readBlock("@theme inline");
const modes = { light, dark };

/** Same value in both modes, so declared once. */
const MODE_INDEPENDENT = ["font-size", "font-weight-medium", "font-weight-normal", "radius"];

type Rgba = [red: number, green: number, blue: number, alpha: number];

function resolveColor(tokens: Tokens, name: string): Rgba {
  const value = tokens.get(name);
  assert.ok(value, `--${name} is not declared`);
  const reference = value.match(/^var\(--([\w-]+)\)$/);
  if (reference) return resolveColor(tokens, reference[1]!);
  const hex = value.match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (hex) return [parseInt(hex[1]!, 16), parseInt(hex[2]!, 16), parseInt(hex[3]!, 16), 1];
  const rgba = value.match(/^rgba\((\d+), (\d+), (\d+), ([\d.]+)\)$/);
  assert.ok(rgba, `--${name}: cannot read the colour "${value}"`);
  return [Number(rgba[1]), Number(rgba[2]), Number(rgba[3]), Number(rgba[4])];
}

function flatten([red, green, blue, alpha]: Rgba, backdrop: Rgba): Rgba {
  const mix = (top: number, bottom: number) => top * alpha + bottom * (1 - alpha);
  return [mix(red, backdrop[0]), mix(green, backdrop[1]), mix(blue, backdrop[2]), 1];
}

function luminance([red, green, blue]: Rgba): number {
  const linear = (channel: number) => {
    const ratio = channel / 255;
    return ratio <= 0.04045 ? ratio / 12.92 : ((ratio + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
}

/** WCAG 2.x contrast; translucent colours are laid over --card first. */
function contrast(tokens: Tokens, foreground: string, background: string): number {
  const surface = flatten(resolveColor(tokens, background), resolveColor(tokens, "card"));
  const text = flatten(resolveColor(tokens, foreground), surface);
  const [darker, lighter] = [luminance(surface), luminance(text)].sort((a, b) => a - b) as [number, number];
  return (lighter + 0.05) / (darker + 0.05);
}

const CRITERIA = ["tr", "cc", "lr", "gra"];
const SOFT_FAMILIES = ["brand", "mascot", "success", "warning", "danger"];

const TEXT_PAIRS: Array<[foreground: string, background: string]> = [
  ["pen", "card"],
  ["pen", "danger-soft"],
  ["foreground", "background"],
  ["foreground", "card"],
  ["card-foreground", "card"],
  ["popover-foreground", "popover"],
  ["secondary-foreground", "secondary"],
  ["accent-foreground", "accent"],
  ["sidebar-foreground", "sidebar"],
  ["sidebar-accent-foreground", "sidebar-accent"],
  ["sidebar-primary-foreground", "sidebar-primary"],
  ["muted-foreground", "card"],
  ["muted-foreground", "background"],
  ["muted-foreground", "muted"],
  ["muted-foreground", "accent"],
  ["primary-foreground", "primary"],
  ["primary-foreground", "primary-hover"],
  ["primary", "card"],
  ["primary", "background"],
  ["destructive-foreground", "destructive"],
  ["destructive", "card"],
  ["streak-foreground", "streak-night"],
  ["streak-night-soft", "streak-night"],
  ["streak-foreground", "streak-ember"],
  ["streak-ember-soft", "streak-ember"],
  ["streak-accent", "streak-ember"],
  ["streak-accent-foreground", "streak-accent"],
  ...SOFT_FAMILIES.map((name): [string, string] => [`${name}-soft-foreground`, `${name}-soft`]),
  ...CRITERIA.flatMap((name): Array<[string, string]> => [
    [`criterion-${name}-foreground`, `criterion-${name}-soft`],
    [`criterion-${name}-foreground`, `criterion-${name}-active`],
    ["foreground", `criterion-${name}-soft`],
    ["foreground", `criterion-${name}-active`],
  ]),
];

const GRAPHIC_PAIRS: Array<[foreground: string, background: string]> = [
  ["input", "card"],
  ["input", "background"],
  ["streak-foreground", "streak-flame"],
  ["streak-flame", "streak-night"],
  ["streak-flame", "streak-ember"],
  ["streak-night-line", "streak-night"],
  ["streak-ember-line", "streak-ember"],
  ...CRITERIA.map((name): [string, string] => [`criterion-${name}-solid`, "card"]),
];

describe("theme tokens", () => {
  it("declares every token in both light and dark", () => {
    const themed = [...light.keys()].filter((name) => !MODE_INDEPENDENT.includes(name));
    assert.deepEqual(themed.sort(), [...dark.keys()].sort());
  });

  it("exposes every colour and shadow to Tailwind, and nothing undeclared", () => {
    for (const name of dark.keys()) {
      const [utility, source] = name.startsWith("elevation-")
        ? [name.replace("elevation-", "shadow-"), name]
        : [`color-${name}`, name];
      assert.equal(exposed.get(utility), `var(--${source})`, `--${utility}`);
    }
    for (const [name, value] of exposed) {
      for (const [, source] of value.matchAll(/var\(--([\w-]+)\)/g)) {
        assert.ok(light.has(source!), `--${name} points at the undeclared --${source}`);
      }
    }
  });

  it("only uses declared colours for criteria and severity classes", () => {
    const classes = [
      ...Object.values(CRITERION_STYLES).flatMap(({ labelKey: _labelKey, ...styles }) => Object.values(styles)),
      ...Object.values(SEVERITY_BADGE_CLASS),
    ].flatMap((value) => value.split(" "));
    const notColours = new Set(["border-transparent", "decoration-2", "ring-2"]);
    const colours = classes
      .map((name) => name.slice(name.lastIndexOf(":") + 1))
      .filter((name) => !notColours.has(name))
      .flatMap((name) => name.match(/^(?:bg|text|border|ring|decoration)-(.+)$/)?.[1] ?? []);
    assert.ok(colours.length > 0);
    for (const colour of colours) assert.ok(exposed.has(`color-${colour}`), `no token for "${colour}"`);
  });

  for (const [mode, tokens] of Object.entries(modes)) {
    it(`keeps text readable in ${mode}`, () => {
      for (const [foreground, background] of TEXT_PAIRS) {
        const ratio = contrast(tokens, foreground, background);
        assert.ok(ratio >= 4.5, `--${foreground} on --${background}: ${ratio.toFixed(2)} < 4.5`);
      }
    });

    it(`keeps field borders and graphics visible in ${mode}`, () => {
      for (const [foreground, background] of GRAPHIC_PAIRS) {
        const ratio = contrast(tokens, foreground, background);
        assert.ok(ratio >= 3, `--${foreground} on --${background}: ${ratio.toFixed(2)} < 3`);
      }
    });
  }

  it("honours reduced motion for the whole app", () => {
    const block = themeCss.slice(themeCss.indexOf("@media (prefers-reduced-motion: reduce)"));
    assert.match(block, /^@media[^{]+\{\s*\*,\s*::before,\s*::after \{/);
    for (const property of ["animation-duration", "transition-duration", "scroll-behavior"]) {
      assert.match(block, new RegExp(`${property}: [^;]+ !important;`));
    }
  });
});

describe("self-hosted fonts", () => {
  const allFaces = [...fontsCss.matchAll(/@font-face \{([^}]+)\}/g)].map((match) => match[1]!);

  it("come from our own origin and swap in without hiding text", () => {
    for (const face of allFaces) {
      const path = face.match(/url\('(\/fonts\/[^']+)'\)/)?.[1];
      assert.ok(path, "font URL must be a local /fonts/ path");
      assert.equal(readFileSync(join(WEB_DIR, "public", path)).toString("latin1", 0, 4), "wOF2");
      assert.match(face, /font-display: swap;/);
    }
    assert.doesNotMatch(fontsCss + themeCss, /https?:\/\//);
  });

  for (const family of ["Inter", "Patrick Hand"]) {
    it(`${family} covers Vietnamese letters and the dong sign`, () => {
      const faces = allFaces.filter((face) => face.includes(`font-family: '${family}';`));
      assert.equal(faces.length, 2);
      const ranges = faces.flatMap((face) =>
        [...face.matchAll(/U\+([0-9A-F]+)(?:-([0-9A-F]+))?/g)].map(
          ([, from, to]): [number, number] => [parseInt(from!, 16), parseInt(to ?? from!, 16)],
        ),
      );
      for (const character of "ếữđĐơƯăẵộỹàêô₫") {
        const code = character.codePointAt(0)!;
        assert.ok(ranges.some(([from, to]) => code >= from && code <= to), `"${character}" is not covered`);
      }
    });
  }
});

/** Runs a theme script the way the browser would and returns the classes it leaves on <html>. */
function runThemeScript(script: string, saved: string | null, deviceIsDark: boolean) {
  const classes = new Set<string>();
  const style: { colorScheme?: string } = {};
  const localStorage = { getItem: (key: string) => (key === THEME_STORAGE_KEY ? saved : null) };
  const matchMedia = () => ({ matches: deviceIsDark });
  vm.runInNewContext(script, {
    document: {
      documentElement: {
        classList: {
          add: (...names: string[]) => names.forEach((name) => classes.add(name)),
          remove: (...names: string[]) => names.forEach((name) => classes.delete(name)),
        },
        style,
      },
    },
    localStorage,
    matchMedia,
    window: { localStorage, matchMedia },
  });
  return { dark: classes.has("dark"), colorScheme: style.colorScheme };
}

const THEME_CASES: [saved: string | null, deviceIsDark: boolean, dark: boolean][] = [
  [null, false, false],
  [null, true, false],
  ["light", true, false],
  ["dark", false, true],
  ["system", false, false],
  ["system", true, true],
];

describe("app theme", () => {
  const indexHtml = readFileSync(join(WEB_DIR, "index.html"), "utf8");
  const earlyScript = [...indexHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)]
    .map((match) => match[1]!)
    .find((script) => script.includes("prefers-color-scheme"));

  it("follows the saved choice, and the device only when asked to", async () => {
    assert.equal(THEME_TOGGLE_ENABLED, true);
    const html = await renderUnderRoot(() => null, await createTestI18n("vi"));
    const script = html.match(/<script>([\s\S]*?)<\/script>/)?.[1];
    assert.ok(script, "the root layout must render the theme provider");
    for (const [saved, deviceIsDark, dark] of THEME_CASES) {
      assert.equal(runThemeScript(script, saved, deviceIsDark).dark, dark, `${saved}, dark device: ${deviceIsDark}`);
    }
  });

  it("starts the page in the same theme before the app has loaded", () => {
    assert.ok(earlyScript, "index.html must apply the saved theme");
    for (const [saved, deviceIsDark, dark] of THEME_CASES) {
      assert.deepEqual(
        runThemeScript(earlyScript, saved, deviceIsDark),
        { dark, colorScheme: dark ? "dark" : undefined },
        `${saved}, dark device: ${deviceIsDark}`,
      );
    }
  });

  it("starts in light when storage is blocked", () => {
    assert.ok(earlyScript);
    assert.doesNotThrow(() => vm.runInNewContext(earlyScript, {
      window: { get localStorage() { throw new Error("blocked"); } },
    }));
  });
});
