import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { CustomSignInForm } from "../src/app/components/auth/custom-sign-in-form.tsx";
import en from "../src/i18n/locales/en/auth.json" with { type: "json" };
import vi from "../src/i18n/locales/vi/auth.json" with { type: "json" };
import { Route } from "../src/routes/_auth/sign-in.tsx";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const validateSearch = Route.options.validateSearch as (
  search: Record<string, unknown>,
) => { returnUrl?: string; error?: string };

describe("sign-in page after a dead verification link", () => {
  it("keeps the two link errors from the URL and drops any other value", () => {
    assert.equal(validateSearch({ error: "TOKEN_EXPIRED" }).error, "TOKEN_EXPIRED");
    assert.equal(validateSearch({ error: "INVALID_TOKEN" }).error, "INVALID_TOKEN");
    for (const error of ["Call 0900 000 000 to unlock", "toString", "", 1, ["TOKEN_EXPIRED"], undefined]) {
      assert.equal(validateSearch({ error }).error, undefined);
    }
    assert.equal(validateSearch({ error: "x", returnUrl: "/tracking" }).returnUrl, "/tracking");
  });

  for (const [lng, messages] of [["en", en], ["vi", vi]] as const) {
    it(`explains the dead link and points to the password reset (${lng})`, async () => {
      const i18n = await createTestI18n(lng);
      const message = messages.errors.verifyLinkInvalid;
      // The message names the button exactly as the form shows it.
      assert.ok(message.includes(messages.signIn.forgotPassword));

      const html = await renderUnderRoot(() => <CustomSignInForm hasDeadVerifyLink />, i18n);
      assert.ok(html.includes(message), html);
      const plain = await renderUnderRoot(() => <CustomSignInForm />, i18n);
      assert.equal(plain.includes(message), false);
    });
  }
});
