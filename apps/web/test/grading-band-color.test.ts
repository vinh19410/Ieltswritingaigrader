import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  getBandBarWidthPercent,
  getBandColorClass,
  getBandLabelKey,
} from "../src/app/components/grading-band-color.ts";

describe("getBandColorClass", () => {
  it("maps IELTS bands to score-bar Tailwind classes", () => {
    assert.equal(getBandColorClass(9), "bg-green-500");
    assert.equal(getBandColorClass(8), "bg-green-500");
    assert.equal(getBandColorClass(7.5), "bg-blue-500");
    assert.equal(getBandColorClass(7), "bg-blue-500");
    assert.equal(getBandColorClass(6.5), "bg-yellow-500");
    assert.equal(getBandColorClass(6), "bg-yellow-500");
    assert.equal(getBandColorClass(5.5), "bg-orange-500");
    assert.equal(getBandColorClass(5), "bg-orange-500");
    assert.equal(getBandColorClass(4.5), "bg-red-500");
    assert.equal(getBandColorClass(4), "bg-red-500");
  });
});

describe("getBandLabelKey", () => {
  it("maps bands to label keys used by i18n grading.bandLabel.*", () => {
    assert.equal(getBandLabelKey(8), "excellent");
    assert.equal(getBandLabelKey(7), "good");
    assert.equal(getBandLabelKey(6), "competent");
    assert.equal(getBandLabelKey(5), "modest");
    assert.equal(getBandLabelKey(4.5), "needsImprovement");
  });
});

describe("getBandBarWidthPercent", () => {
  it("scales band to 0–100 relative to band 9", () => {
    assert.equal(getBandBarWidthPercent(0), 0);
    assert.equal(getBandBarWidthPercent(4.5), 50);
    assert.equal(getBandBarWidthPercent(9), 100);
    assert.equal(getBandBarWidthPercent(10), 100);
  });
});
