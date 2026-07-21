import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { getProductDeviceGuardState } from "../src/app/components/product-device-guard.tsx";

describe("getProductDeviceGuardState", () => {
  it("blocks phone-sized coarse pointer devices", () => {
    assert.equal(
      getProductDeviceGuardState({ coarsePointer: true, width: 390, orientation: "portrait" }),
      "unsupported-phone",
    );
  });

  it("asks portrait tablets to rotate", () => {
    assert.equal(
      getProductDeviceGuardState({ coarsePointer: true, width: 820, orientation: "portrait" }),
      "rotate-tablet",
    );
  });

  it("supports iPad Air landscape dimensions", () => {
    assert.equal(
      getProductDeviceGuardState({ coarsePointer: true, width: 1180, orientation: "landscape" }),
      "supported",
    );
  });

  it("does not block narrow fine-pointer desktop windows", () => {
    assert.equal(
      getProductDeviceGuardState({ coarsePointer: false, width: 500, orientation: "landscape" }),
      "supported",
    );
  });

  it("wraps only product route groups with the guard", () => {
    const productRoutes = [
      "../src/routes/_app.tsx",
      "../src/routes/_fullscreen.tsx",
    ];
    const publicRoutes = [
      "../src/routes/index.tsx",
      "../src/routes/_auth.tsx",
      "../src/routes/onboarding.tsx",
      "../src/routes/privacy.tsx",
      "../src/routes/terms.tsx",
      "../src/routes/shared.$shareToken.tsx",
    ];

    for (const route of productRoutes) {
      const source = readFileSync(new URL(route, import.meta.url), "utf8");
      assert.match(source, /<ProductDeviceGuard>/);
    }

    for (const route of publicRoutes) {
      const source = readFileSync(new URL(route, import.meta.url), "utf8");
      assert.doesNotMatch(source, /ProductDeviceGuard/);
    }
  });
});
