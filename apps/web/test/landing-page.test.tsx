import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { describe, it } from "node:test";
import React from "react";
import { PRICING_TIERS } from "@writebuddy/contracts";
import { LandingSampleResult } from "../src/app/components/landing-sample-result.tsx";
import { PublicPageHeader } from "../src/app/components/public-page-header.tsx";
import { StepChoosePath } from "../src/app/components/onboarding/step-choose-path.tsx";
import { StepCompletion } from "../src/app/components/onboarding/step-completion.tsx";
import { StepCurrentBand } from "../src/app/components/onboarding/step-current-band.tsx";
import { StepTargetBand } from "../src/app/components/onboarding/step-target-band.tsx";
import { Route as TermsRoute } from "../src/routes/terms.tsx";
import enAuth from "../src/i18n/locales/en/auth.json" with { type: "json" };
import enOnboarding from "../src/i18n/locales/en/onboarding.json" with { type: "json" };
import viAuth from "../src/i18n/locales/vi/auth.json" with { type: "json" };
import viBilling from "../src/i18n/locales/vi/billing.json" with { type: "json" };
import viLanding from "../src/i18n/locales/vi/landing.json" with { type: "json" };
import viOnboarding from "../src/i18n/locales/vi/onboarding.json" with { type: "json" };
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

// The real hook needs Vite's env and a signed-in session; the page only needs its answer.
const visitorHook = `data:text/javascript,${encodeURIComponent(
  "export const useEmailCapture = () => ({ shouldShow: true, submitted: false, loading: false, error: null, submit: async () => {} });",
)}`;
registerHooks({
  resolve: (specifier, context, nextResolve) =>
    specifier.endsWith("/use-email-capture")
      ? { url: visitorHook, format: "module", shortCircuit: true }
      : nextResolve(specifier, context),
});
const { EmailCaptureForm } = await import("../src/app/components/email-capture-inline.tsx");
const { LandingPage } = await import("../src/app/components/landing-page.tsx");

async function render(ui: React.ReactNode, lng: "vi" | "en" = "vi") {
  const instance = await createTestI18n(lng);
  instance.addResourceBundle("vi", "auth", viAuth);
  instance.addResourceBundle("en", "auth", enAuth);
  instance.addResourceBundle("vi", "onboarding", viOnboarding);
  instance.addResourceBundle("en", "onboarding", enOnboarding);
  const html = await renderUnderRoot(() => <div data-testid="page">{ui}</div>, instance);
  const start = html.indexOf('<div data-testid="page">');
  assert.notEqual(start, -1, "the page did not render");
  return html.slice(start).replaceAll("&amp;", "&");
}

const renderLanding = (lng?: "vi" | "en") => render(<LandingPage />, lng);

const count = (html: string, pattern: RegExp) => html.match(pattern)?.length ?? 0;
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("LandingPage", () => {
  it("has one h1 and keeps the ways to sign in and sign up", async () => {
    const html = await renderLanding();
    assert.equal(count(html, /<h1/g), 1);
    assert.match(html, new RegExp(`<h1[^>]*>${viAuth.landing.headline}</h1>`));
    assert.match(html, /href="\/sign-in"/);
    assert.ok(count(html, /href="\/sign-up"/g) >= 2);
  });

  it("takes its prices and daily limit from the pricing tiers", async () => {
    const page = text(await renderLanding());
    const { free, premium } = PRICING_TIERS;
    assert.ok(page.includes(`${free.dailyGradingLimit} bài chấm miễn phí mỗi ngày`));
    assert.ok(page.includes(`${premium.price.toLocaleString("vi-VN")}đ`));
    assert.ok(page.includes(`${premium.annualPrice.toLocaleString("vi-VN")}đ/năm`));
    for (const feature of Object.values(viBilling.plans.features)) {
      assert.ok(page.includes(feature.replace("{{limit}}", String(free.dailyGradingLimit))), feature);
    }
  });

  it("shows no Vietnamese plan names or features in English", async () => {
    const html = await renderLanding("en");
    assert.doesNotMatch(text(html.slice(html.indexOf('id="pricing"'))), /Miễn phí|Bài tập|lần chấm|Lịch sử/);
  });

  it("makes no claim nobody can check, and does not sell drills the app lacks", async () => {
    for (const lng of ["vi", "en"] as const) {
      const page = text(await renderLanding(lng));
      assert.doesNotMatch(page, /500\+|60 ?%|học viên|Minh Anh|Quốc Huy|Văn Đức/);
      assert.ok(!page.includes(lng === "vi" ? "Luyện tập thích ứng" : "Adaptive Practice"));
    }
    assert.match(text(await renderLanding()), new RegExp(viLanding.features.rewrite.title));
  });

  it("does not say AI in any heading, link or button", async () => {
    for (const lng of ["vi", "en"] as const) {
      const html = await renderLanding(lng);
      for (const [, label] of html.matchAll(/<(?:h[1-3]|a|button)\b[^>]*>(.*?)<\/(?:h[1-3]|a|button)>/gs)) {
        assert.doesNotMatch(text(label), /\bAI\b/);
      }
    }
  });

  it("links to every section it names, and to the legal pages, blog and contact", async () => {
    const html = await renderLanding();
    for (const section of ["features", "sample", "pricing"]) {
      assert.match(html, new RegExp(`href="/#${section}"`));
      assert.match(html, new RegExp(`id="${section}"`));
    }
    const footer = html.slice(html.indexOf("<footer"));
    for (const href of ["/terms", "/privacy", "https://blog.writebuddy.io.vn", "mailto:contact@writebuddy.io"]) {
      assert.ok(footer.includes(`href="${href}"`), href);
    }
  });
});

describe("LandingSampleResult", () => {
  it("says it is an example right next to the score", async () => {
    const page = text(await render(<LandingSampleResult />));
    assert.match(page, /Ví dụ minh họa\s+Band tổng 6\.5 trên 9/);
  });
});

describe("PublicPageHeader", () => {
  it("offers a menu button for narrow screens and a way past the navigation", async () => {
    const html = await render(<PublicPageHeader />);
    assert.match(html, /<button[^>]*aria-label="Mở menu"/);
    assert.match(html, /Bỏ qua tới nội dung/);
    assert.match(html, /href="https:\/\/blog\.writebuddy\.io\.vn"/);
  });

  it("also heads the terms page", async () => {
    const Terms = TermsRoute.options.component as React.ComponentType;
    const html = await render(<Terms />);
    assert.match(html, /aria-label="Mở menu"/);
    assert.equal(count(html, /<h1/g), 1);
  });
});

describe("EmailCaptureForm", () => {
  const form = (state: { submitted?: boolean; failed?: boolean }) =>
    render(
      <EmailCaptureForm
        source="landing_page"
        submitted={state.submitted ?? false}
        failed={state.failed ?? false}
        loading={false}
        onSubmit={async () => {}}
      />,
    );

  it("reports a failure and keeps the form", async () => {
    const html = await form({ failed: true });
    assert.match(html, /role="alert"[^>]*>Chưa lưu được email/);
    assert.match(html, /<input[^>]*aria-invalid="true"/);
  });

  it("confirms once saved and shows no error before anything is sent", async () => {
    assert.match(await form({ submitted: true }), /role="status"[^>]*>Đã lưu email của bạn/);
    assert.doesNotMatch(await form({}), /role="alert"/);
  });
});

describe("onboarding steps", () => {
  const noop = () => {};

  it("starts on the recommended way to find a band", async () => {
    const html = await render(<StepChoosePath onChooseEntryTest={noop} onChooseSelfSelect={noop} />);
    assert.equal(count(html, /role="radio"/g), 2);
    assert.match(html, /role="radio" aria-checked="true"[^>]*value="entryTest"/);
  });

  it("does not go on until a band is chosen, and remembers the choice", async () => {
    const step = (initialBand: number | null) =>
      render(<StepCurrentBand initialBand={initialBand} onSelectBand={noop} onBack={noop} />);
    assert.match(await step(null), /<button[^>]*disabled=""[^>]*>Tiếp theo/);
    const chosen = await step(5.5);
    assert.match(chosen, /aria-checked="true"[^>]*value="5.5"/);
    assert.doesNotMatch(chosen, /<button[^>]*disabled=""[^>]*>Tiếp theo/);
  });

  const target = (currentBand: number, initialTarget: number | null) =>
    render(
      <StepTargetBand
        currentBand={currentBand}
        initialTarget={initialTarget}
        onSelectTarget={noop}
        onBack={noop}
      />,
    );

  it("only offers targets above the current band and drops one that no longer fits", async () => {
    const html = await target(7, 6.5);
    assert.deepEqual(
      [...html.matchAll(/role="radio"[^>]*value="([\d.]+)"/g)].map((match) => match[1]),
      ["7.5", "8", "8.5", "9"],
    );
    assert.doesNotMatch(html, /aria-checked="true"/);
  });

  it("explains the way out when there is no higher band", async () => {
    const html = await target(9, null);
    assert.equal(count(html, /role="radio"/g), 0);
    assert.match(html, /band cao nhất/);
  });

  it("ends with the mascot cheering and both bands", async () => {
    const html = await render(
      <StepCompletion currentBand={5.5} targetBand={7} onComplete={noop} onBack={noop} isPending={false} />,
    );
    assert.equal(count(html, /data-pose="cheer"/g), 1);
    assert.match(text(html), /Hiện tại\s+5\.5\s+Mục tiêu\s+7\.0/);
  });
});
