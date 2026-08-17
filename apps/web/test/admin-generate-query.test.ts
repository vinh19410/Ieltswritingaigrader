import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { adminGenerateQuery } from "../src/app/api-client.ts";

describe("adminGenerateQuery", () => {
  it("adds force=true only when opted in", () => {
    assert.equal(adminGenerateQuery(true), "?force=true");
    assert.equal(adminGenerateQuery(false), "");
    assert.equal(adminGenerateQuery(undefined), "");
  });
});
