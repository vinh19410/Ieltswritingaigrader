import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";
import { Route } from "../src/routes/terms.tsx";

describe("terms of service", () => {
  it("states the free plan's daily grading limit", async () => {
    const html = await renderUnderRoot(Route.options.component!, await createTestI18n("vi"));
    const limit = PRICING_TIERS.free.dailyGradingLimit;

    assert.match(html, new RegExp(`được giới hạn ${limit} lượt chấm bài mỗi ngày`));
    assert.doesNotMatch(html, /10 lượt/);
  });
});
