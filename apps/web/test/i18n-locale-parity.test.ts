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

type Copy = [key: string, text: unknown];

function copyOf(value: unknown, prefix = ""): Copy[] {
  if (value === null || typeof value !== "object") return [[prefix, value]];
  return Object.entries(value).flatMap(([key, child]) => copyOf(child, prefix ? `${prefix}.${key}` : key));
}

const readCopy = (language: string, namespace: string) =>
  copyOf(JSON.parse(readFileSync(join(LOCALES_DIR, language, `${namespace}.json`), "utf8")));

/** English has a singular and a plural where Vietnamese has one text, so both count as that one key. */
const PLURAL_SUFFIX = /_(one|other)$/;
const baseKey = (key: string) => key.replace(PLURAL_SUFFIX, "");
const keysOf = (copy: Copy[]) => [...new Set(copy.map(([key]) => baseKey(key)))].sort();

/** The names in `{{name}}` and `{{name, format}}`. */
const variablesIn = (text: unknown) =>
  [...new Set([...String(text).matchAll(/\{\{\s*([^\s,}]+)/g)].map(([, name]) => name))].sort();
const variablesOf = (copy: Copy[]) => copy.map(([key, text]) => `${baseKey(key)}: ${variablesIn(text).join(", ")}`);

describe("vi and en copy", () => {
  it("has the same namespaces in both languages", () => {
    assert.deepEqual(namespacesOf("vi"), namespacesOf("en"));
  });

  for (const namespace of namespacesOf("vi")) {
    it(`has the same keys in ${namespace}.json`, () => {
      assert.deepEqual(keysOf(readCopy("vi", namespace)), keysOf(readCopy("en", namespace)));
    });

    it(`fills in the same variables in ${namespace}.json`, () => {
      // Every form of a plural is compared, so one form cannot miss a variable the other has.
      assert.deepEqual(
        [...new Set(variablesOf(readCopy("vi", namespace)))].sort(),
        [...new Set(variablesOf(readCopy("en", namespace)))].sort(),
      );
    });

    it(`has both forms of every English plural in ${namespace}.json`, () => {
      const keys = new Set(readCopy("en", namespace).map(([key]) => key));
      const missing = [...keys]
        .filter((key) => PLURAL_SUFFIX.test(key))
        .flatMap((key) => ["_one", "_other"].map((form) => baseKey(key) + form))
        .filter((key) => !keys.has(key));
      assert.deepEqual(missing, []);
    });
  }

  it("reads a variable by its name, whatever its format or spacing", () => {
    assert.deepEqual(variablesIn("{{limit, number}} of {{ total }}, {{limit}}"), ["limit", "total"]);
  });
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
