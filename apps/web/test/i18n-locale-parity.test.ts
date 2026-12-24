import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { after, describe, it } from "node:test";

const LOCALES_DIR = join(import.meta.dirname, "../src/i18n/locales");
const LANGUAGES = ["vi", "en"] as const;

const namespacesOf = (language: string) =>
  readdirSync(join(LOCALES_DIR, language))
    .filter((file) => file.endsWith(".json"))
    .map((file) => file.slice(0, -".json".length))
    .sort();

function keyPaths(value: unknown, prefix = ""): string[] {
  if (value === null || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, child]) => keyPaths(child, prefix ? `${prefix}.${key}` : key));
}

const readKeys = (language: string, namespace: string) =>
  keyPaths(JSON.parse(readFileSync(join(LOCALES_DIR, language, `${namespace}.json`), "utf8"))).sort();

describe("vi and en copy", () => {
  it("has the same namespaces in both languages", () => {
    assert.deepEqual(namespacesOf("vi"), namespacesOf("en"));
  });

  for (const namespace of namespacesOf("vi")) {
    it(`has the same keys in ${namespace}.json`, () => {
      assert.deepEqual(readKeys("vi", namespace), readKeys("en", namespace));
    });
  }
});

describe("app i18n instance", () => {
  const original = {
    document: Object.getOwnPropertyDescriptor(globalThis, "document"),
    localStorage: Object.getOwnPropertyDescriptor(globalThis, "localStorage"),
  };
  after(() => {
    for (const [name, descriptor] of Object.entries(original)) {
      if (descriptor) Object.defineProperty(globalThis, name, descriptor);
      else Reflect.deleteProperty(globalThis, name);
    }
  });

  it("registers every namespace and keeps <html lang> in step with the language", async () => {
    const documentElement = { lang: "" };
    const saved = new Map<string, string>();
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: {
        getItem: (key: string) => saved.get(key) ?? null,
        setItem: (key: string, value: string) => void saved.set(key, value),
      },
    });
    Object.defineProperty(globalThis, "document", { configurable: true, value: { documentElement } });

    const { default: i18n } = await import("../src/i18n/index.ts");

    for (const language of LANGUAGES) {
      for (const namespace of namespacesOf(language)) {
        assert.ok(i18n.hasResourceBundle(language, namespace), `${language}/${namespace} is not registered`);
      }
    }

    assert.equal(documentElement.lang, "vi", "the first language is applied on load");
    await i18n.changeLanguage("en");
    assert.equal(documentElement.lang, "en");
    await i18n.changeLanguage("vi");
    assert.equal(documentElement.lang, "vi");
    await i18n.changeLanguage("fr");
    assert.equal(documentElement.lang, "en", "an unsupported locale shows the English fallback");

    Reflect.deleteProperty(globalThis, "document");
    await assert.doesNotReject(i18n.changeLanguage("vi"));
  });
});
