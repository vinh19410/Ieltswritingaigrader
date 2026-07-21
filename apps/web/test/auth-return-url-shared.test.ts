import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { sanitizeAuthReturnUrl } from "../src/app/auth-return-url.ts";
import { buildSignInRedirectHref } from "../src/app/auth-sign-in-redirect.ts";
import { buildAbsoluteShareUrl, canShareSubmission } from "../src/app/components/share-url-helpers.ts";
import {
  maskSharedLocation,
  maskSharedPathname,
  scrubSharedTokenFromSentryEvent,
} from "../src/app/shared-analytics-hygiene.ts";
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
      assert.equal(
        buildSignInRedirectHref("/shared/abc123"),
        "/sign-in?returnUrl=%2Fshared%2Fabc123",
      );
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
    assert.equal(
      maskSharedPathname("/shared-submissions/supersecrettoken/comments"),
      "/shared-submissions/:shareToken/comments",
    );
    assert.equal(
      maskSharedLocation("https://app.writebuddy.vn/shared/supersecrettoken?x=1"),
      "https://app.writebuddy.vn/shared/:shareToken",
    );
    const scrubbed = scrubSharedTokenFromSentryEvent({
      request: { url: "https://app.writebuddy.vn/shared/supersecrettoken?x=1" },
      transaction: "/shared/supersecrettoken",
      extra: { path: "/shared/supersecrettoken" },
      breadcrumbs: [
        { message: "open /shared/supersecrettoken", data: { url: "/shared/supersecrettoken" } },
        {
          message: "fetch /shared-submissions/supersecrettoken/comments",
          data: { url: "https://api.writebuddy.vn/shared-submissions/supersecrettoken/comments" },
        },
      ],
    });
    assert.equal(scrubbed.request?.url?.includes("supersecrettoken"), false);
    assert.equal(scrubbed.transaction, "/shared/:shareToken");
    assert.equal(scrubbed.extra?.path, "/shared/:shareToken");
    assert.equal(scrubbed.breadcrumbs?.[0]?.message?.includes("supersecrettoken"), false);
    assert.equal(scrubbed.breadcrumbs?.[1]?.message?.includes("supersecrettoken"), false);
    assert.equal(scrubbed.breadcrumbs?.[1]?.data?.url?.includes("supersecrettoken"), false);
  });

  it("never fetches rewrite without submissionId", () => {
    assert.equal(shouldFetchRewrite(undefined, false), false);
    assert.equal(shouldFetchRewrite(undefined, true), false);
    assert.equal(shouldFetchRewrite("sub-1", false), true);
  });
});
