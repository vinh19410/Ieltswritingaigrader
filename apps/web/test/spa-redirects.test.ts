import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8");

const rules = read("../public/_redirects")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line && !line.startsWith("#"))
  .map((line) => line.split(/\s+/));

/** Every address of the app, with an example in place of each parameter. */
const addresses = [
  ...new Set(
    [.../fullPaths:([\s\S]*?)fileRoutesByTo/.exec(read("../src/routeTree.gen.ts"))![1]!.matchAll(/'([^']+)'/g)]
      .map(([, path]) => path!.replace(/\$\w+/g, "example").replace(/(.)\/$/, "$1"))
      .filter((path) => path !== "/"),
  ),
];

function covers(source: string, address: string) {
  return source.endsWith("*") ? address.startsWith(source.slice(0, -1)) : address === source;
}

describe("public/_redirects", () => {
  it("serves the app for every route, or the page would answer 404", () => {
    assert.ok(addresses.length > 20, addresses.join(" "));
    const missing = addresses.filter((address) => !rules.some(([source]) => covers(source!, address)));
    assert.deepEqual(missing, []);
  });

  it("only rewrites to the app, without changing the address", () => {
    for (const [source, ...rest] of rules) assert.deepEqual(rest, ["/", "200"], source);
  });

  it("holds no rule without a route", () => {
    const unused = rules.filter(([source]) => !addresses.some((address) => covers(source!, address)));
    assert.deepEqual(unused, []);
  });

  it("never covers a file, as rules win over files", () => {
    for (const file of ["/", "/assets/index-old.js", "/build-info.json", "/favicon.svg", "/fonts/any.woff2"]) {
      assert.deepEqual(rules.filter(([source]) => covers(source!, file)), [], file);
    }
  });
});
