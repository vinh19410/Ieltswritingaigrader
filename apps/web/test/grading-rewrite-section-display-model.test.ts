import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { GradingRewriteResponse, ImprovedEssayCollocation } from "@writebuddy/contracts";
import {
  getRewriteSectionCacheAvailability,
  getRewriteSectionDisplayModel,
  shouldFetchRewrite,
} from "../src/app/components/grading-rewrite-section-display-model.ts";

const phrases = Array.from({ length: 10 }, (_, index) => `topic phrase ${index + 1}`);
const fullEssayRewrite = [
  `Introduction using ${phrases.slice(0, 2).join(", ")}.`,
  `First body using ${phrases.slice(2, 5).join(", ")}.`,
  `Second body using ${phrases.slice(5, 8).join(", ")}.`,
  `Conclusion using ${phrases.slice(8).join(", ")}.`,
].join("\n\n");

function collocation(phrase: string): ImprovedEssayCollocation {
  return {
    phrase,
    phonetic: "/topic/",
    meaningVi: "cum tu theo chu de",
  };
}

const cachedCollocations = phrases.map(collocation);

const upgradedBands = {
  taskResponse: 7,
  coherenceCohesion: 7.5,
  lexicalResource: 8,
  grammaticalRange: 7,
} as const;

describe("rewrite section display model", () => {
  it("renders legacy cached rewrite and collocations while allowing endpoint refresh for score metadata", () => {
    const availability = getRewriteSectionCacheAvailability({
      cachedRewrite: fullEssayRewrite,
      cachedCollocations,
    });
    const model = getRewriteSectionDisplayModel({
      cachedRewrite: fullEssayRewrite,
      cachedCollocations,
    });

    assert.deepEqual(availability, {
      hasReplayableCachedData: true,
      hasCompleteCachedMetadata: false,
    });
    assert.equal(shouldFetchRewrite("submission-1", availability.hasCompleteCachedMetadata), true);
    assert.equal(model.fullEssayRewrite, fullEssayRewrite);
    assert.equal(model.collocations.length, 10);
    assert.equal(model.upgradedOverallBand, undefined);
    assert.equal(model.upgradedBands, undefined);
    assert.equal(model.wordCount, undefined);
  });

  it("uses complete cached score metadata without refetching", () => {
    const availability = getRewriteSectionCacheAvailability({
      cachedRewrite: fullEssayRewrite,
      cachedCollocations,
      cachedUpgradedBands: upgradedBands,
      cachedUpgradedOverallBand: 7.5,
      cachedWordCount: 286,
    });
    const model = getRewriteSectionDisplayModel({
      cachedRewrite: fullEssayRewrite,
      cachedCollocations,
      cachedUpgradedBands: upgradedBands,
      cachedUpgradedOverallBand: 7.5,
      cachedWordCount: 286,
    });

    assert.equal(availability.hasCompleteCachedMetadata, true);
    assert.equal(shouldFetchRewrite("submission-1", availability.hasCompleteCachedMetadata), false);
    assert.equal(model.upgradedOverallBand, 7.5);
    assert.deepEqual(model.upgradedBands, upgradedBands);
    assert.equal(model.wordCount, 286);
  });

  it("prefers fresh endpoint data over legacy cached rewrite metadata", () => {
    const endpointData: GradingRewriteResponse = {
      fullEssayRewrite,
      topicCollocations: cachedCollocations,
      upgradedBands,
      upgradedOverallBand: 7.5,
      wordCount: 292,
    };
    const model = getRewriteSectionDisplayModel({
      endpointData,
      cachedRewrite: fullEssayRewrite,
      cachedCollocations,
    });

    assert.equal(model.fullEssayRewrite, endpointData.fullEssayRewrite);
    assert.equal(model.upgradedOverallBand, 7.5);
    assert.equal(model.wordCount, 292);
  });

  it("rejects structurally invalid cached rewrites even when metadata is complete", () => {
    const invalidRewrite = fullEssayRewrite.replace(/\n\n/gu, " ");
    const availability = getRewriteSectionCacheAvailability({
      cachedRewrite: invalidRewrite,
      cachedCollocations,
      cachedUpgradedBands: upgradedBands,
      cachedUpgradedOverallBand: 7.5,
      cachedWordCount: 286,
    });
    const model = getRewriteSectionDisplayModel({
      cachedRewrite: invalidRewrite,
      cachedCollocations,
      cachedUpgradedBands: upgradedBands,
      cachedUpgradedOverallBand: 7.5,
      cachedWordCount: 286,
    });

    assert.deepEqual(availability, {
      hasReplayableCachedData: false,
      hasCompleteCachedMetadata: false,
    });
    assert.equal(shouldFetchRewrite("submission-1", availability.hasCompleteCachedMetadata), true);
    assert.equal(model.fullEssayRewrite, undefined);
    assert.deepEqual(model.collocations, []);
  });
});
