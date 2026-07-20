import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeAuthReturnUrl } from "../src/app/auth-return-url.ts";
import { buildAbsoluteShareUrl, canShareSubmission } from "../src/app/components/share-url-helpers.ts";
import { maskSharedPathname, scrubSharedTokenFromSentryEvent } from "../src/app/shared-analytics-hygiene.ts";
import { shouldFetchRewrite } from "../src/app/components/grading-rewrite-section-display-model.ts";

describe("shared submission web helpers", () => {
  it("allows shared return urls and rejects open redirects", () => {
    const previousWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window: { location: { origin: string } } }).window = {
      location: { origin: "https://app.writebuddy.vn" },
    };
    try {
      assert.equal(sanitizeAuthReturnUrl("/shared/abc123"), "/shared/abc123");
      assert.equal(sanitizeAuthReturnUrl("//evil.example"), "/questions");
    } finally {
      if (previousWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window: unknown }).window = previousWindow;
      }
    }
  });

  it("builds absolute share urls and gates share UI by submission id", () => {
    assert.equal(buildAbsoluteShareUrl("tok", "https://app.writebuddy.vn"), "https://app.writebuddy.vn/shared/tok");
    assert.equal(canShareSubmission("id-1"), true);
    assert.equal(canShareSubmission(undefined), false);
  });

  it("masks share tokens for analytics and sentry", () => {
    assert.equal(maskSharedPathname("/shared/supersecrettoken"), "/shared/:shareToken");
    const scrubbed = scrubSharedTokenFromSentryEvent({
      request: { url: "https://app.writebuddy.vn/shared/supersecrettoken?x=1" },
      transaction: "/shared/supersecrettoken",
    });
    assert.equal(scrubbed.request?.url?.includes("supersecrettoken"), false);
    assert.equal(scrubbed.transaction, "/shared/:shareToken");
  });

  it("never fetches rewrite without submissionId", () => {
    assert.equal(shouldFetchRewrite(undefined, false), false);
    assert.equal(shouldFetchRewrite(undefined, true), false);
    assert.equal(shouldFetchRewrite("sub-1", false), true);
  });
});
