import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  AUTH_ERROR_MESSAGE_KEYS,
  authErrorCode,
  authErrorMessageKey,
  settleAuthCall,
} from "../src/app/auth/auth-error-message.ts";
import en from "../src/i18n/locales/en/auth.json" with { type: "json" };
import vi from "../src/i18n/locales/vi/auth.json" with { type: "json" };

function lookUp(messages: unknown, key: string): unknown {
  return key.split(".").reduce<unknown>(
    (value, part) => (value as Record<string, unknown> | undefined)?.[part],
    messages,
  );
}

describe("auth error messages", () => {
  it("turns every kind of failure into a code", () => {
    assert.equal(authErrorCode({ status: 401, code: "INVALID_EMAIL_OR_PASSWORD" }), "INVALID_EMAIL_OR_PASSWORD");
    assert.equal(authErrorCode({ status: 429, code: "ANYTHING" }), "rate_limited");
    assert.equal(authErrorCode({ status: 503, code: "ANYTHING" }), "server_unavailable");
    assert.equal(authErrorCode({ status: 400 }), "unknown");
    assert.equal(authErrorCode(new TypeError("Failed to fetch")), "network_error");
    assert.equal(authErrorCode(undefined), "network_error");
  });

  it("falls back to the action that failed for codes without a message", () => {
    assert.equal(authErrorMessageKey("INVALID_EMAIL_OR_PASSWORD", "x"), "errors.invalidCredentials");
    assert.equal(authErrorMessageKey("account_not_linked", "x"), "errors.accountNotLinked");
    assert.equal(authErrorMessageKey("SOMETHING_NEW", "signIn.errors.signInFailed"), "signIn.errors.signInFailed");
    assert.equal(authErrorMessageKey("toString", "x"), "x");
  });

  it("says the email may be in use when the account could not be saved", () => {
    // Better Auth answers a sign-up that lost the race for an email with this.
    const code = authErrorCode({ status: 422, code: "FAILED_TO_CREATE_USER" });
    const key = authErrorMessageKey(code, "signUp.errors.signUpFailed");
    assert.match(String(lookUp(vi, key)), /Có thể email này đã được sử dụng/);
    assert.match(String(lookUp(en, key)), /email may already be in use/);
  });

  it("has every message in both languages", () => {
    const fallbacks = [
      "signIn.errors.signInFailed", "signUp.errors.signUpFailed", "forgotPassword.failed",
      "resetPassword.failed", "ssoCallback.failed",
    ];
    for (const key of [...AUTH_ERROR_MESSAGE_KEYS, ...fallbacks]) {
      for (const messages of [en, vi]) {
        const message = lookUp(messages, key);
        assert.ok(typeof message === "string" && message.length > 0, key);
      }
    }
  });

  it("settles answered and thrown failures the same way", async () => {
    assert.deepEqual(
      await settleAuthCall(Promise.resolve({ data: { token: "t" }, error: null })),
      { data: { token: "t" }, errorCode: null },
    );
    assert.deepEqual(
      await settleAuthCall(Promise.resolve({ data: null, error: { status: 403, code: "EMAIL_NOT_VERIFIED" } })),
      { data: null, errorCode: "EMAIL_NOT_VERIFIED" },
    );
    assert.deepEqual(
      await settleAuthCall(Promise.reject(new TypeError("Failed to fetch"))),
      { data: null, errorCode: "network_error" },
    );
  });
});
