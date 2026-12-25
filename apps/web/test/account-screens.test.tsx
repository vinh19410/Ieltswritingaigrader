import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { AuthCard, AuthDivider, PasswordVisibilityButton } from "../src/app/components/auth/auth-form-parts.tsx";
import { CustomSignInForm } from "../src/app/components/auth/custom-sign-in-form.tsx";
import { CustomSignUpForm } from "../src/app/components/auth/custom-sign-up-form.tsx";
import { ForgotPasswordForm } from "../src/app/components/auth/forgot-password-form.tsx";
import { ResetPasswordForm } from "../src/app/components/auth/reset-password-form.tsx";
import { SharedCommentsSection } from "../src/app/components/shared-comments-section.tsx";
import { sharedCommentsQueryOptions } from "../src/app/server-state-query-options.ts";
import enAuth from "../src/i18n/locales/en/auth.json" with { type: "json" };
import enCommon from "../src/i18n/locales/en/common.json" with { type: "json" };
import viAuth from "../src/i18n/locales/vi/auth.json" with { type: "json" };
import viCommon from "../src/i18n/locales/vi/common.json" with { type: "json" };
import { Route as PrivacyRoute } from "../src/routes/privacy.tsx";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const LANGUAGES = [
  ["vi", viAuth, viCommon],
  ["en", enAuth, enCommon],
] as const;

const inputTag = (html: string, id: string) => html.match(new RegExp(`<input[^>]*\\bid="${id}"[^>]*>`))?.[0] ?? "";
const alertOf = (html: string) => html.match(/role="alert"[^>]*>(.*?)<\/div><\/div>/su)?.[1] ?? "";

describe("account forms", () => {
  it("tells password managers what each field is", async () => {
    const vi = await createTestI18n("vi");
    const signIn = await renderUnderRoot(() => <CustomSignInForm />, vi);
    assert.match(inputTag(signIn, "email"), /autoComplete="email"/i);
    assert.match(inputTag(signIn, "password"), /autoComplete="current-password"/i);

    const signUp = await renderUnderRoot(() => <CustomSignUpForm />, vi);
    assert.match(signUp, /autoComplete="name"/i);
    assert.equal(signUp.match(/autoComplete="new-password"/gi)?.length, 2);

    const forgot = await renderUnderRoot(() => <ForgotPasswordForm />, vi);
    assert.match(forgot, /autoComplete="email"/i);
  });

  it("states the password length before the user gets it wrong", async () => {
    for (const [lng, auth] of LANGUAGES) {
      const html = await renderUnderRoot(() => <CustomSignUpForm />, await createTestI18n(lng));
      assert.ok(html.includes(auth.signUp.passwordHint));
      const hintId = html.match(/aria-describedby="([^"]+)"/)?.[1];
      assert.ok(hintId && html.includes(`<p id="${hintId}"`), "the hint belongs to the field");
    }
  });

  it("links the terms and the privacy policy, in a new tab so the form is kept", async () => {
    for (const [lng, , common] of [["vi", viAuth, ["Điều khoản dịch vụ", "Chính sách bảo mật"]], ["en", enAuth, ["Terms of Service", "Privacy Policy"]]] as const) {
      const html = await renderUnderRoot(() => <CustomSignUpForm />, await createTestI18n(lng));
      const label = html.match(/<label for="terms".*?<\/label>/s)?.[0] ?? "";
      for (const [index, address] of ["/terms", "/privacy"].entries()) {
        const link = label.match(new RegExp(`<a [^>]*href="${address}"[^>]*>(.*?)</a>`));
        assert.equal(link?.[1], common[index]);
        assert.match(link[0], /target="_blank"/);
      }
      assert.doesNotMatch(label, /termsLink|privacyLink/);
    }
  });

  it("hides Google, and the divider with it, when the API has no Google sign-in", async () => {
    const html = await renderUnderRoot(() => <CustomSignInForm />, await createTestI18n("vi"));
    assert.ok(!html.includes("Google"));
    assert.ok(!html.includes(`>${viAuth.signIn.orContinueWith}<`));
  });

  it("announces an error instead of only colouring it", async () => {
    const html = await renderUnderRoot(() => <CustomSignInForm hasDeadVerifyLink />, await createTestI18n("vi"));
    assert.ok(alertOf(html).includes(viAuth.errors.verifyLinkInvalid));
  });

  it("names the eye button after what it does", async () => {
    for (const [lng, auth] of LANGUAGES) {
      const i18n = await createTestI18n(lng);
      for (const isVisible of [false, true]) {
        const html = await renderUnderRoot(
          () => <PasswordVisibilityButton isVisible={isVisible} onToggle={() => {}} />,
          i18n,
        );
        const label = isVisible ? auth.passwordVisibility.hide : auth.passwordVisibility.show;
        assert.ok(html.includes(`aria-label="${label}"`), html);
      }
    }
  });

  it("gives each card one page heading", async () => {
    const html = await renderUnderRoot(
      () => (
        <AuthCard title="TITLE">
          <AuthDivider label="or" />
        </AuthCard>
      ),
      await createTestI18n("vi"),
    );
    assert.deepEqual(html.match(/<h1[^>]*>.*?<\/h1>/g)?.map((h) => h.replace(/<[^>]+>/g, "")), ["TITLE"]);
  });
});

describe("password reset link", () => {
  const previousWindow = globalThis.window;
  afterEach(() => {
    globalThis.window = previousWindow;
  });

  async function openLink(search: string): Promise<string> {
    const i18n = await createTestI18n("vi");
    return renderUnderRoot(() => {
      // Only the form reads this window; the router above it stays on the server path.
      globalThis.window = {
        location: { search, hash: "", pathname: "/reset-password" },
        history: { state: null, replaceState: () => {} },
      } as unknown as typeof window;
      try {
        return ResetPasswordForm();
      } finally {
        globalThis.window = previousWindow;
      }
    }, i18n);
  }

  it("asks for a new password when the link works", async () => {
    const html = await openLink("?token=abc");
    assert.match(inputTag(html, "new-password"), /aria-describedby="new-password-hint"/);
    assert.ok(!html.includes('role="alert"'));
  });

  it("explains an expired link and offers a new one", async () => {
    for (const search of ["?error=INVALID_TOKEN", "?error=INVALID_TOKEN&token=abc", ""]) {
      const html = await openLink(search);
      assert.ok(alertOf(html).includes(viAuth.errors.resetLinkInvalid), search);
      assert.ok(html.includes(viAuth.resetPassword.requestNewLink), search);
      assert.equal(inputTag(html, "new-password"), "");
    }
  });
});

describe("comments on a shared result", () => {
  const comment = {
    content: "Nice essay",
    createdAt: "2026-12-24T03:00:00.000Z",
    updatedAt: "2026-12-24T03:00:00.000Z",
  };

  async function render(lng: "vi" | "en", canComment = true): Promise<string> {
    const queryClient = new QueryClient();
    queryClient.setQueryData(sharedCommentsQueryOptions("tok", 1).queryKey, {
      items: [
        { ...comment, id: "mine", identityMode: "public", displayName: "Lan", avatarUrl: null, isMine: true },
        { ...comment, id: "other", identityMode: "anonymous", isMine: false },
      ],
      page: 1,
      limit: 20,
      total: 2,
      totalPages: 1,
    } as never);
    return renderUnderRoot(
      () => <SharedCommentsSection shareToken="tok" canComment={canComment} />,
      await createTestI18n(lng),
      queryClient,
    );
  }

  it("lets the reader edit and delete only their own comment", async () => {
    const html = await render("vi");
    const [mine, other] = html.match(/<li\b.*?<\/li>/gsu) ?? [];
    assert.ok(mine.includes(viCommon.share.edit) && mine.includes(viCommon.share.delete));
    assert.ok(!other.includes(viCommon.share.edit) && !other.includes(viCommon.share.delete));
    assert.ok(other.includes(viCommon.share.anonymousLabel));
  });

  it("labels the comment box, limits it to 2000 characters and starts anonymous", async () => {
    for (const [lng, , common] of LANGUAGES) {
      const html = await render(lng);
      const box = html.match(/<textarea[^>]*>/)?.[0] ?? "";
      assert.ok(box.includes(`aria-label="${common.share.commentLabel}"`));
      assert.match(box, /maxLength="2000"/i);
      assert.match(html, /role="switch" aria-checked="true"/);
    }
  });

  it("gives the owner no comment box", async () => {
    const html = await render("vi", false);
    assert.ok(!html.includes("<textarea"));
    assert.ok(html.includes(viCommon.share.ownerCannotComment));
  });
});

describe("privacy page", () => {
  it("has the public header and one main heading", async () => {
    const Page = PrivacyRoute.options.component as () => React.ReactNode;
    const html = await renderUnderRoot(() => <Page />, await createTestI18n("vi"));
    assert.equal(html.match(/<h1\b/g)?.length, 1);
    assert.match(html, /<header\b.*<main\b/su);
  });
});
