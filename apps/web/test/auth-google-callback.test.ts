import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, it } from "node:test";
import { isAuthCallbackPath } from "../src/app/auth/auth-callback-url.ts";
import { createNonce, finishGoogleSignIn } from "../src/app/auth/google-sign-in.ts";
import { scrubSharedTokenFromSentryEvent } from "../src/app/shared-analytics-hygiene.ts";

const PENDING_KEY = "wb_google_sign_in";

function run(options: { search?: string; hash?: string; pending?: string | null; exchangeError?: string }) {
  const values = new Map<string, string>();
  const pending = options.pending === undefined
    ? JSON.stringify({ nonce: "right-nonce", returnUrl: "/tracking" })
    : options.pending;
  if (pending !== null) values.set(PENDING_KEY, pending);
  const exchanged: string[] = [];
  const outcome = finishGoogleSignIn(
    { search: new URLSearchParams(options.search), hash: new URLSearchParams(options.hash) },
    {
      getItem: (key) => values.get(key) ?? null,
      setItem: (key, value) => void values.set(key, value),
      removeItem: (key) => void values.delete(key),
    },
    async (code) => {
      exchanged.push(code);
      return { errorCode: options.exchangeError ?? null };
    },
  );
  return { outcome, exchanged, values };
}

describe("Google sign-in callback", () => {
  const previousWindow = (globalThis as { window?: unknown }).window;
  beforeEach(() => {
    (globalThis as { window?: unknown }).window = { location: { origin: "https://app.example.test" } };
  });
  afterEach(() => {
    if (previousWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = previousWindow;
  });

  it("makes nonces the API accepts, never the same one twice", () => {
    const nonces = Array.from({ length: 50 }, createNonce);
    for (const nonce of nonces) assert.match(nonce, /^[A-Za-z0-9_-]{22,64}$/);
    assert.equal(new Set(nonces).size, nonces.length);
  });

  it("exchanges the code and returns to the page the user came from", async () => {
    const { outcome, exchanged, values } = run({ hash: "ott=code-1&nonce=right-nonce" });
    assert.deepEqual(await outcome, { ok: true, returnUrl: "/tracking" });
    assert.deepEqual(exchanged, ["code-1"]);
    assert.equal(values.size, 0, "the nonce works once");
  });

  for (const [name, options] of Object.entries({
    "a wrong nonce": { hash: "ott=code-1&nonce=other" },
    "a missing nonce": { hash: "ott=code-1" },
    "a sign-in this tab never started": { hash: "ott=code-1&nonce=right-nonce", pending: null },
    "damaged stored state": { hash: "ott=code-1&nonce=right-nonce", pending: "{" },
    "a missing code": { hash: "nonce=right-nonce" },
    "codes in the query instead of the fragment": { search: "ott=code-1&nonce=right-nonce" },
  })) {
    it(`never exchanges the code for ${name}`, async () => {
      const { outcome, exchanged } = run(options);
      assert.deepEqual(await outcome, { ok: false, errorCode: "invalid_callback" });
      assert.deepEqual(exchanged, []);
    });
  }

  it("reports the error Google or the API sent back", async () => {
    const { outcome, exchanged, values } = run({
      search: "error=account_not_linked",
      hash: "ott=code-1&nonce=right-nonce",
    });
    assert.deepEqual(await outcome, { ok: false, errorCode: "account_not_linked" });
    assert.deepEqual(exchanged, []);
    assert.equal(values.size, 0);
  });

  it("reports a refused code", async () => {
    const { outcome } = run({ hash: "ott=used&nonce=right-nonce", exchangeError: "invalid_callback" });
    assert.deepEqual(await outcome, { ok: false, errorCode: "invalid_callback" });
  });

  it("never returns to another site", async () => {
    const { outcome } = run({
      hash: "ott=code-1&nonce=n",
      pending: JSON.stringify({ nonce: "n", returnUrl: "//evil.example" }),
    });
    assert.deepEqual(await outcome, { ok: true, returnUrl: "/questions" });
  });
});

describe("one-time codes in URLs", () => {
  it("knows the pages that receive them", () => {
    assert.equal(isAuthCallbackPath("/reset-password"), true);
    assert.equal(isAuthCallbackPath("/sso-callback/"), true);
    assert.equal(isAuthCallbackPath("/sign-in"), false);
  });

  it("never reach Sentry", () => {
    const scrubbed = scrubSharedTokenFromSentryEvent({
      request: {
        url: "https://app.example.test/reset-password?token=SECRET",
        headers: { Referer: "https://app.example.test/reset-password?token=SECRET" },
      },
      transaction: "/reset-password?token=SECRET",
      breadcrumbs: [
        { message: "to /sso-callback#ott=SECRET&nonce=SECRET", data: { from: "/sso-callback#ott=SECRET&nonce=SECRET" } },
      ],
      extra: { url: "/reset-password?a=1&token=SECRET&b=2" },
    });
    assert.equal(JSON.stringify(scrubbed).includes("SECRET"), false);
    assert.equal(scrubbed.extra?.url, "/reset-password?a=1&token=:redacted&b=2");
  });
});
