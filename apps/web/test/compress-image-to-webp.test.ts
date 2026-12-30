import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  compressImageToWebp,
  computeShrinkDimensions,
  WEBP_COMPRESSION_PRESETS,
} from "../src/app/lib/compress-image-to-webp";
import { buildMediaUrl } from "../src/app/lib/media-url";

describe("computeShrinkDimensions", () => {
  it("keeps dimensions unchanged when within maxDimension", () => {
    assert.deepEqual(computeShrinkDimensions(1200, 800, 2000), {
      width: 1200,
      height: 800,
      resized: false,
    });
  });

  it("shrinks proportionally when exceeding maxDimension", () => {
    assert.deepEqual(computeShrinkDimensions(4000, 2000, 2000), {
      width: 2000,
      height: 1000,
      resized: true,
    });
    assert.deepEqual(computeShrinkDimensions(1024, 2048, 512), {
      width: 256,
      height: 512,
      resized: true,
    });
  });
});

describe("compressImageToWebp", () => {
  it("falls back to original File in Node environment without createImageBitmap", async () => {
    const file = new File([new Uint8Array([1, 2, 3])], "chart.png", { type: "image/png" });
    const out = await compressImageToWebp(file, "task1");
    assert.equal(out, file);
    assert.equal(WEBP_COMPRESSION_PRESETS.task1.maxOutputBytes, 5 * 1024 * 1024);
    assert.equal(WEBP_COMPRESSION_PRESETS.avatar.maxOutputBytes, 2 * 1024 * 1024);
  });
});

describe("buildMediaUrl", () => {
  it("returns valid http(s) URLs verbatim and rejects empty/non-http values", () => {
    assert.equal(
      buildMediaUrl(" https://cms.writebuddy.io.vn/writing-questions/a.webp ", "thumb"),
      "https://cms.writebuddy.io.vn/writing-questions/a.webp",
    );
    assert.equal(buildMediaUrl(""), undefined);
    assert.equal(buildMediaUrl(null), undefined);
    assert.equal(buildMediaUrl("javascript:alert(1)"), undefined);
  });
});
