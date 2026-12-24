import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import {
  getProductDeviceGuardState,
  requiresWritingDevice,
} from "../src/app/components/product-device-guard.tsx";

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

  it("guards the writing routes only, from one guard that stays mounted", () => {
    const unguardedRoutes = [
      "../src/routes/_app.tsx",
      "../src/routes/index.tsx",
      "../src/routes/_auth.tsx",
      "../src/routes/onboarding.tsx",
      "../src/routes/privacy.tsx",
      "../src/routes/terms.tsx",
      "../src/routes/shared.$shareToken.tsx",
    ];
    const fullscreen = readFileSync(new URL("../src/routes/_fullscreen.tsx", import.meta.url), "utf8");

    assert.equal(fullscreen.match(/<ProductDeviceGuard\b/g)?.length, 1);
    assert.match(fullscreen, /<ProductDeviceGuard enabled=\{requiresWritingDevice\(pathname\)\}>/);

    for (const route of unguardedRoutes) {
      const source = readFileSync(new URL(route, import.meta.url), "utf8");
      assert.doesNotMatch(source, /ProductDeviceGuard/, route);
    }
  });
});

describe("requiresWritingDevice", () => {
  for (const pathname of ["/submit/abc123", "/submit/custom", "/submit/abc123/", "/full-test", "/full-test/"]) {
    it(`needs a big screen on ${pathname}`, () => {
      assert.equal(requiresWritingDevice(pathname), true);
    });
  }

  for (const pathname of [
    "/full-test/results",
    "/full-test/results/",
    "/full-tests",
    "/plans",
    "/checkout",
    "/questions",
    "/results",
    "/submissions",
    "/submit",
    "/",
  ]) {
    it(`opens on any screen on ${pathname}`, () => {
      assert.equal(requiresWritingDevice(pathname), false);
    });
  }
});
