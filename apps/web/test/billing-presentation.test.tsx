import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import { PRICING_TIERS, type SubscriptionResponse, type TransactionResponse } from "@writebuddy/contracts";
import enBilling from "../src/i18n/locales/en/billing.json" with { type: "json" };
import enCommon from "../src/i18n/locales/en/common.json" with { type: "json" };
import enNav from "../src/i18n/locales/en/nav.json" with { type: "json" };
import viBilling from "../src/i18n/locales/vi/billing.json" with { type: "json" };
import viCommon from "../src/i18n/locales/vi/common.json" with { type: "json" };
import viNav from "../src/i18n/locales/vi/nav.json" with { type: "json" };
import { CheckoutCountdownTimer } from "../src/app/components/checkout-countdown-timer.tsx";
import { CheckoutQrDisplay, copyText } from "../src/app/components/checkout-qr-display.tsx";
import { CheckoutSuccessView } from "../src/app/components/checkout-success-view.tsx";
import { SubscriptionPaymentHistory } from "../src/app/components/subscription-payment-history.tsx";
import { SubscriptionPlans } from "../src/app/components/SubscriptionPlans.tsx";
import { SubscriptionStatusCard } from "../src/app/components/subscription-status-card.tsx";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

type Seed = { key: readonly unknown[]; data?: unknown };

/** Seeds each query with its data, or with a failure when no data is given. */
async function render(Page: () => React.ReactNode, seeds: Seed[] = [], lng: "vi" | "en" = "vi") {
  // Without this a failed query starts over on mount, before its error can be rendered.
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  for (const { key, data } of seeds) {
    if (data !== undefined) client.setQueryData(key, data);
    else client.getQueryCache().build(client, { queryKey: key }).setState({ status: "error", error: new Error("offline") });
  }
  return renderUnderRoot(Page, await createTestI18n(lng), client);
}

const vnd = (amount: number) => `${amount.toLocaleString("vi-VN")}đ`;
const { free, premium, pro } = PRICING_TIERS;

const subscription = (over: Partial<SubscriptionResponse> = {}): SubscriptionResponse => ({
  tier: "premium",
  period: "monthly",
  startDate: "2026-12-01T08:00:00.000Z",
  endDate: "2027-01-01T08:00:00.000Z",
  autoRenew: true,
  status: "active",
  ...over,
});
const withSubscription = (data?: SubscriptionResponse | null): Seed[] => [{ key: ["subscription"], data }];

describe("plans", () => {
  it("shows the prices of the price list and the saving worked out from them", async () => {
    const html = await render(() => <SubscriptionPlans />, withSubscription(null));

    for (const amount of [free.price, premium.price, premium.annualPrice, premium.price * 12 - premium.annualPrice]) {
      assert.ok(html.includes(vnd(amount)), `missing ${vnd(amount)}`);
    }
    assert.match(html, /href="\/checkout\?tier=premium&amp;period=monthly"/);
  });

  for (const lng of ["vi", "en"] as const) {
    it(`lists every feature of the price list in the page language (${lng})`, async () => {
      const html = await render(() => <SubscriptionPlans />, withSubscription(null), lng);
      const { features } = (lng === "vi" ? viBilling : enBilling).plans;

      assert.equal(Object.keys(features).length, free.features.length + premium.features.length);
      for (const feature of Object.values(features)) {
        assert.ok(html.includes(feature.replace("{{limit}}", String(free.dailyGradingLimit))), feature);
      }
      if (lng === "en") assert.doesNotMatch(html, /Chấm bài|Bài tập|Lịch sử/);
    });
  }

  for (const lng of ["vi", "en"] as const) {
    it(`sells only the free and premium plans (${lng})`, async () => {
      const html = await render(() => <SubscriptionPlans />, withSubscription(null), lng);

      assert.equal(html.match(/role="group"/g)?.length, 2);
      assert.doesNotMatch(html, /\bPro\b/);
      assert.ok(!html.includes(vnd(pro.price)));
    });
  }

  it("marks the current plan of a premium member and lets them renew it", async () => {
    const html = await render(() => <SubscriptionPlans />, withSubscription(subscription()));

    assert.ok(html.includes(viBilling.plans.current));
    assert.match(html, new RegExp(`href="/checkout\\?tier=premium&amp;period=monthly"[^>]*>${viBilling.plans.renew}<`));
    assert.ok(!html.includes(viBilling.plans.upgrade));
  });

  for (const lng of ["vi", "en"] as const) {
    it(`shows a cancelled member when the plan ends and offers no payment that would cut it short (${lng})`, async () => {
      const endDate = new Date(Date.now() + 10 * 86_400_000);
      const html = await render(
        () => <SubscriptionPlans />,
        withSubscription(subscription({ status: "cancelled", autoRenew: false, endDate: endDate.toISOString() })),
        lng,
      );

      const { plans } = lng === "vi" ? viBilling : enBilling;
      const date = endDate.toLocaleDateString(lng === "vi" ? "vi-VN" : "en-US", { year: "numeric", month: "long", day: "numeric" });
      assert.ok(html.includes(plans.cancelledUntil.replace("{{date}}", date)));
      assert.ok(html.includes(plans.current));
      assert.doesNotMatch(html, /href="\/checkout/);
    });
  }

  for (const status of ["cancelled", "expired"] as const) {
    it(`sells the plan again once a ${status} one has run out`, async () => {
      const endDate = new Date(Date.now() - 86_400_000).toISOString();
      const html = await render(() => <SubscriptionPlans />, withSubscription(subscription({ status, endDate })));

      assert.match(html, new RegExp(`href="/checkout\\?tier=premium&amp;period=monthly"[^>]*>${viBilling.plans.upgrade}<`));
      assert.ok(!html.includes(viBilling.plans.current) && !html.includes(viBilling.plans.renew));
    });
  }

  it("offers no renewal to someone without a plan", async () => {
    const html = await render(() => <SubscriptionPlans />, withSubscription(null));

    assert.ok(!html.includes(viBilling.plans.renew) && !html.includes(viBilling.plans.current));
  });

  it("calls the paid plan by the name it is sold under", () => {
    for (const copy of [viCommon, enCommon].map((common) => JSON.stringify(common))) assert.doesNotMatch(copy, /\bPro\b/);
  });

  it("writes no price into the copy and makes no unproven promise", () => {
    for (const copy of [viBilling, enBilling].map((billing) => JSON.stringify(billing))) {
      assert.doesNotMatch(copy, /\d[.,]?\d{3}|\d\s*%/);
      assert.doesNotMatch(copy, /30 giây|30 seconds|bất cứ lúc nào|any\s?time/i);
    }
  });

  it("names the plan that is sold on the sidebar button", () => {
    assert.equal(viNav.sidebar.upgradePro, "Nâng cấp Premium");
    assert.equal(enNav.sidebar.upgradePro, "Upgrade to Premium");
  });
});

describe("checkout", () => {
  const order = { qrUrl: "data:image/png;base64,AAAA", orderCode: "WB7K2M9QXA", amount: premium.price };
  const qr = (expired: boolean) => render(() => <CheckoutQrDisplay {...order} expired={expired} onNewOrder={() => {}} />);

  it("shows the code on white with the amount and the transfer content", async () => {
    const html = await qr(false);

    assert.match(html, /bg-white[^>]*>\s*<img[^>]*src="data:image\/png;base64,AAAA"/);
    assert.match(html, new RegExp(`select-all">${vnd(order.amount)}<`));
    assert.match(html, new RegExp(`select-all">${order.orderCode}<`));
    assert.ok(html.includes(viBilling.checkout.copyAmount) && html.includes(viBilling.checkout.copyContent));
  });

  it("removes everything that could still be paid once the order has expired", async () => {
    const html = await qr(true);

    assert.doesNotMatch(html, /<img/);
    assert.ok(!html.includes(order.orderCode) && !html.includes(vnd(order.amount)));
    assert.ok(html.includes(viBilling.checkout.expired.newOrder));
    assert.ok(html.includes(viBilling.checkout.expired.description));
  });

  it("counts down without interrupting screen readers", async () => {
    const expiresAt = new Date(Date.now() + 300_500).toISOString();
    const html = await render(() => <CheckoutCountdownTimer expiresAt={expiresAt} onExpired={() => {}} />);

    const timer = html.match(/<div role="timer"[^>]*>.*?<\/div>/)?.[0] ?? "";
    assert.match(timer, />(05:00|04:59)</);
    assert.doesNotMatch(timer, /aria-live|role="(status|alert)"/);
  });

  it("gives the success page its own heading and a way home", async () => {
    const html = await render(() => <CheckoutSuccessView />);

    assert.match(html, new RegExp(`<h1[^>]*>${viBilling.checkout.success.title}</h1>`));
    assert.match(html, /<a[^>]*href="\/"/);
  });
});

describe("copying the transfer details", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "navigator");
  const setNavigator = (value: unknown) => Object.defineProperty(globalThis, "navigator", { value, configurable: true });
  afterEach(() => {
    if (original) Object.defineProperty(globalThis, "navigator", original);
    else Reflect.deleteProperty(globalThis, "navigator");
  });

  it("passes the text on unchanged", async () => {
    const written: string[] = [];
    setNavigator({ clipboard: { writeText: async (text: string) => void written.push(text) } });

    assert.equal(await copyText("WB7K2M9QXA"), true);
    assert.deepEqual(written, ["WB7K2M9QXA"]);
  });

  it("reports a refusal, and a browser without a clipboard", async () => {
    setNavigator({ clipboard: { writeText: async () => { throw new Error("NotAllowedError"); } } });
    assert.equal(await copyText("x"), false);

    setNavigator({});
    assert.equal(await copyText("x"), false);
  });
});

describe("subscription card", () => {
  it("offers Premium, the plan that is sold, on the free plan", async () => {
    const html = await render(() => <SubscriptionStatusCard />, withSubscription(null));

    assert.ok(html.includes(viBilling.plans.upgrade));
    assert.doesNotMatch(html, /\bPro\b/);
  });

  it("does not call a member free when the plan could not be loaded", async () => {
    const html = await render(() => <SubscriptionStatusCard />, withSubscription());

    assert.match(html, /role="alert"/);
    assert.ok(html.includes(viBilling.status.loadFailed));
    assert.ok(!html.includes(viBilling.plans.upgrade));
  });

  it("labels the renewal switch and reflects its value", async () => {
    const html = await render(() => <SubscriptionStatusCard />, withSubscription(subscription({ autoRenew: false })));

    const id = html.match(/<button[^>]*role="switch"[^>]*>/)?.[0].match(/ id="([^"]+)"/)?.[1];
    assert.ok(id && html.includes(`for="${id}"`));
    assert.match(html, /role="switch" aria-checked="false"/);
  });

  for (const lng of ["vi", "en"] as const) {
    it(`shows a cancelled member when the plan ends instead of a renewal that would cut it short (${lng})`, async () => {
      const endDate = new Date(Date.now() + 10 * 86_400_000);
      const html = await render(
        () => <SubscriptionStatusCard />,
        withSubscription(subscription({ status: "cancelled", autoRenew: false, endDate: endDate.toISOString() })),
        lng,
      );

      const date = endDate.toLocaleDateString(lng === "vi" ? "vi-VN" : "en-US", { year: "numeric", month: "long", day: "numeric" });
      assert.ok(html.includes((lng === "vi" ? viBilling : enBilling).plans.cancelledUntil.replace("{{date}}", date)));
      assert.doesNotMatch(html, /<button/);
    });
  }

  it("lets a cancelled member renew once the plan has run out", async () => {
    const endDate = new Date(Date.now() - 86_400_000).toISOString();
    const html = await render(() => <SubscriptionStatusCard />, withSubscription(subscription({ status: "cancelled", endDate })));

    assert.match(html, new RegExp(`<button[^>]*>${viCommon.subscription.renew}</button>`));
    assert.ok(!html.includes(viBilling.plans.cancelledUntil.split("{{")[0]));
  });
});

describe("payment history", () => {
  const transaction: TransactionResponse = {
    id: "t1",
    amount: premium.annualPrice,
    orderCode: "WB7K2M9QXA",
    transactionDate: "2026-12-05T05:00:00.000Z",
    bankGateway: "MBBank",
  };
  const history = (data: TransactionResponse[] | undefined, lng?: "vi" | "en") =>
    render(() => <SubscriptionPaymentHistory />, [{ key: ["transactions"], data }], lng);

  it("lists payments with the date in the reader's language", async () => {
    const [vi, en] = await Promise.all([history([transaction]), history([transaction], "en")]);

    assert.ok(vi.includes(vnd(premium.annualPrice)) && vi.includes("WB7K2M9QXA") && vi.includes("5/12/2026"));
    assert.ok(en.includes("12/5/2026") && en.includes(enBilling.history.title));
  });

  it("tells an empty history from one that failed to load", async () => {
    const [empty, failed] = await Promise.all([history([]), history(undefined)]);

    assert.ok(empty.includes(viBilling.history.empty) && !empty.includes(viBilling.history.loadFailed));
    assert.ok(failed.includes(viBilling.history.loadFailed) && !failed.includes(viBilling.history.empty));
  });
});
