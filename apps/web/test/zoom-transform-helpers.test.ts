import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  clampOffset,
  clampScale,
  computeZoomOffset,
  nextZoomStep,
} from "../src/app/components/essay-submission/zoom-transform-helpers";

describe("clampScale", () => {
  it("clamps below the minimum to 0.5 (zoom below fit is allowed)", () => {
    assert.equal(clampScale(0.2), 0.5);
    assert.equal(clampScale(0), 0.5);
  });

  it("clamps above the maximum to 5", () => {
    assert.equal(clampScale(5.1), 5);
    assert.equal(clampScale(100), 5);
  });

  it("keeps values inside [0.5, 5] unchanged", () => {
    assert.equal(clampScale(0.5), 0.5);
    assert.equal(clampScale(0.9), 0.9);
    assert.equal(clampScale(1), 1);
    assert.equal(clampScale(2.5), 2.5);
    assert.equal(clampScale(5), 5);
  });
});

describe("nextZoomStep", () => {
  it("steps out from 100% to 90% (the exact sub-fit preset)", () => {
    assert.equal(nextZoomStep(1, -1), 0.9);
  });

  it("steps back in from 90% to 100%", () => {
    assert.equal(nextZoomStep(0.9, 1), 1);
  });

  it("steps in from 100% to 110%", () => {
    assert.equal(nextZoomStep(1, 1), 1.1);
  });

  it("returns the floor when already at or below the smallest stop", () => {
    assert.equal(nextZoomStep(0.5, -1), 0.5);
    assert.equal(nextZoomStep(0.4, -1), 0.5);
  });

  it("returns the ceiling when already at or above the largest stop", () => {
    assert.equal(nextZoomStep(5, 1), 5);
    assert.equal(nextZoomStep(6, 1), 5);
  });

  it("snaps a continuous scale (from wheel/pinch) to the adjacent stop", () => {
    // 1.13 sits between 1.1 and 1.25
    assert.equal(nextZoomStep(1.13, 1), 1.25);
    assert.equal(nextZoomStep(1.13, -1), 1.1);
  });
});

describe("computeZoomOffset", () => {
  const center = { x: 400, y: 300 };

  it("keeps the image point under the pointer fixed after zoom", () => {
    const pointer = { x: 520, y: 190 };
    const offset = { x: -40, y: 25 };
    const scale = 1.6;
    const nextScale = 2.4;

    const next = computeZoomOffset({ pointer, center, offset, scale, nextScale });

    // Image-space coordinate of the point under the pointer must be identical
    // before and after the zoom — that is the zoom-around-point invariant.
    const before = {
      x: (pointer.x - center.x - offset.x) / scale,
      y: (pointer.y - center.y - offset.y) / scale,
    };
    const after = {
      x: (pointer.x - center.x - next.x) / nextScale,
      y: (pointer.y - center.y - next.y) / nextScale,
    };
    assert.ok(Math.abs(before.x - after.x) < 1e-9);
    assert.ok(Math.abs(before.y - after.y) < 1e-9);
  });

  it("returns the same offset when the scale does not change", () => {
    const pointer = { x: 100, y: 100 };
    const offset = { x: 33, y: -7 };
    const next = computeZoomOffset({
      pointer,
      center,
      offset,
      scale: 2,
      nextScale: 2,
    });
    assert.ok(Math.abs(next.x - offset.x) < 1e-9);
    assert.ok(Math.abs(next.y - offset.y) < 1e-9);
  });

  it("zooming at the viewport center keeps the offset proportional to scale", () => {
    const offset = { x: 60, y: -30 };
    const next = computeZoomOffset({
      pointer: center,
      center,
      offset,
      scale: 2,
      nextScale: 4,
    });
    // Anchor at the center: the image center stays at the viewport center, so
    // the offset simply scales with the zoom factor.
    assert.ok(Math.abs(next.x - 120) < 1e-9);
    assert.ok(Math.abs(next.y + 60) < 1e-9);
  });
});

describe("clampOffset", () => {
  const rendered = { width: 800, height: 600 };
  const viewport = { width: 1000, height: 800 };

  it("locks an axis to 0 when the scaled image fits inside the viewport", () => {
    // 800 * 1.2 = 960 < 1000 (x fits), 600 * 1.2 = 720 < 800 (y fits)
    const clamped = clampOffset({ x: 120, y: -80 }, 1.2, rendered, viewport);
    assert.equal(clamped.x, 0);
    assert.equal(clamped.y, 0);
  });

  it("bounds each axis to the symmetric pan range when the image overflows", () => {
    // scale 2: x overflow max = (1600-1000)/2 = 300, y overflow max = (1200-800)/2 = 200
    const over = clampOffset({ x: 999, y: 999 }, 2, rendered, viewport);
    assert.equal(over.x, 300);
    assert.equal(over.y, 200);

    const under = clampOffset({ x: -999, y: -999 }, 2, rendered, viewport);
    assert.equal(under.x, -300);
    assert.equal(under.y, -200);
  });

  it("clamps axes independently (x clamped, y untouched in range)", () => {
    // scale 2: x overflow max = 300 (clamps 400 → 300), y range is ±200 and
    // 150 is already inside it — axes clamp independently.
    const clamped = clampOffset({ x: 400, y: 150 }, 2, rendered, viewport);
    assert.equal(clamped.x, 300);
    assert.equal(clamped.y, 150);
  });

  it("returns the offset unchanged when it is already inside the range", () => {
    const clamped = clampOffset({ x: 100, y: -50 }, 2, rendered, viewport);
    assert.equal(clamped.x, 100);
    assert.equal(clamped.y, -50);
  });

  it("forces offset back to 0 when the scale returns to 1 (image fits)", () => {
    const clamped = clampOffset({ x: 250, y: 250 }, 1, rendered, viewport);
    assert.equal(clamped.x, 0);
    assert.equal(clamped.y, 0);
  });
});
