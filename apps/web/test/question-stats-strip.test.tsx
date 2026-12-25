import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import type { CriterionErrorBreakdownItem } from "@writebuddy/contracts";
import viQuestions from "../src/i18n/locales/vi/questions.json" with { type: "json" };
import { QuestionStatsStrip, getWeakestCriterion } from "../src/app/components/question-stats-strip.tsx";
import {
  quotaQueryOptions,
  trackingProgressQueryOptions,
  userSettingsQueryOptions,
} from "../src/app/server-state-query-options.ts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const RESET_AT = "2026-12-24T17:00:00.000Z";
const { stats } = viQuestions;

const breakdown = (counts: [number, number, number, number]): CriterionErrorBreakdownItem[] =>
  (["taskResponse", "coherenceCohesion", "lexicalResource", "grammaticalRange"] as const).map(
    (criterion, i) => ({ criterion, count: counts[i] }) as CriterionErrorBreakdownItem,
  );

type Data = {
  remaining?: number;
  settings?: { targetBand: number | null; currentBand: number | null };
  progress?: { overallBand: number | null; counts: [number, number, number, number] };
  plan?: string | { status: string; endDate: string };
};

async function render({ remaining, settings, progress, plan }: Data, failing: readonly (readonly unknown[])[] = []) {
  // Without this a failed query starts over on mount, before its error can be rendered.
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  if (remaining !== undefined) {
    client.setQueryData(quotaQueryOptions().queryKey, { remaining, total: 3, resetAt: RESET_AT } as never);
  }
  if (settings) client.setQueryData(userSettingsQueryOptions().queryKey, settings as never);
  if (progress) {
    client.setQueryData(trackingProgressQueryOptions().queryKey, {
      overallBand: progress.overallBand,
      criterionErrorBreakdown: breakdown(progress.counts),
    } as never);
  }
  if (plan) client.setQueryData(["subscription"], typeof plan === "string" ? { status: plan } : plan);
  for (const queryKey of failing) {
    client.getQueryCache().build(client, { queryKey }).setState({ status: "error", error: new Error("offline") });
  }
  return renderUnderRoot(() => <QuestionStatsStrip />, await createTestI18n("vi"), client);
}

const SETTINGS = { targetBand: 7, currentBand: null };
const PROGRESS = { overallBand: 6.5, counts: [1, 2, 9, 4] as [number, number, number, number] };
const busyTiles = (html: string) => html.match(/aria-busy="true"/g)?.length ?? 0;

describe("question stats strip", () => {
  it("shows gradings left with the time they reset", async () => {
    const html = await render({ remaining: 3, settings: SETTINGS, progress: PROGRESS });
    assert.match(html, />Còn 3\/3 lượt/);
    assert.match(html, /00:00 25[/-]12/);
    assert.doesNotMatch(html, /bg-(warning|danger)-soft /);
    assert.equal(busyTiles(html), 0);
  });

  it("shows how many are left once some are used", async () => {
    const html = await render({ remaining: 2, settings: SETTINGS, progress: PROGRESS });
    assert.match(html, />Còn 2\/3 lượt/);
    assert.doesNotMatch(html, /bg-(warning|danger)-soft /);
  });

  it("warns on the last grading, in words as well as colour", async () => {
    const html = await render({ remaining: 1, settings: SETTINGS, progress: PROGRESS });
    assert.ok(html.includes(stats.gradings.last));
    assert.match(html, /bg-warning-soft/);
  });

  it("says when gradings reopen once they run out", async () => {
    const html = await render({ remaining: 0, settings: SETTINGS, progress: PROGRESS });
    assert.ok(html.includes(stats.gradings.none));
    assert.ok(html.includes(stats.gradings.reopens.split("{{")[0]));
    assert.match(html, /00:00 25[/-]12/);
    assert.match(html, /bg-danger-soft/);
  });

  it("leaves gradings out for a learner on a plan", async () => {
    const html = await render({ remaining: 0, settings: SETTINGS, progress: PROGRESS, plan: "active" });
    assert.ok(!html.includes(stats.gradings.label));
    assert.ok(html.includes(stats.target.label));
  });

  it("treats a cancelled plan as a plan until it runs out", async () => {
    const endingIn = (days: number) => ({
      status: "cancelled",
      endDate: new Date(Date.now() + days * 86_400_000).toISOString(),
    });
    const data = { remaining: 0, settings: SETTINGS, progress: PROGRESS };
    assert.ok(!(await render({ ...data, plan: endingIn(3) })).includes(stats.gradings.label));
    assert.ok((await render({ ...data, plan: endingIn(-3) })).includes(stats.gradings.label));
  });

  it("sends a learner without a target band to their profile", async () => {
    const html = await render({ remaining: 3, settings: { targetBand: null, currentBand: null }, progress: PROGRESS });
    assert.match(html, new RegExp(`href="/profile"[^>]*>${stats.target.set}<`));
  });

  it("names the criterion with the most errors, and nothing when there are none", async () => {
    assert.ok((await render({ remaining: 3, settings: SETTINGS, progress: PROGRESS })).includes(stats.criterion.lexicalResource));
    const none = await render({ remaining: 3, settings: SETTINGS, progress: { overallBand: null, counts: [0, 0, 0, 0] } });
    assert.ok(!none.includes(stats.criterion.label));
    assert.ok(none.includes(stats.target.noBandYet));
  });

  it("loads and fails one tile at a time", async () => {
    const html = await render({ settings: SETTINGS }, [trackingProgressQueryOptions().queryKey]);
    assert.equal(busyTiles(html), 1);
    assert.ok(html.includes("7.0"));
    assert.equal(html.split(stats.error).length - 1, 1);
    assert.match(html, new RegExp(`aria-label="[^"]+: ${stats.criterion.label}"`));
  });
});

describe("question stats strip with an incomplete reply", () => {
  it("leaves out the missing figures and still renders", async () => {
    const client = new QueryClient();
    client.setQueryData(quotaQueryOptions().queryKey, { remaining: 3, total: 3, resetAt: RESET_AT } as never);
    client.setQueryData(userSettingsQueryOptions().queryKey, { targetBand: 7 } as never);
    client.setQueryData(trackingProgressQueryOptions().queryKey, {} as never);
    const html = await renderUnderRoot(() => <QuestionStatsStrip />, await createTestI18n("vi"), client);
    assert.ok(html.includes("7.0"));
    assert.ok(html.includes(stats.target.noBandYet));
    assert.ok(!html.includes(stats.criterion.label));
  });
});

describe("getWeakestCriterion", () => {
  it("picks the highest count and keeps the first on a tie", () => {
    assert.equal(getWeakestCriterion(breakdown([0, 5, 5, 1]))?.criterion, "coherenceCohesion");
  });

  it("returns null without any errors", () => {
    assert.equal(getWeakestCriterion(breakdown([0, 0, 0, 0])), null);
    assert.equal(getWeakestCriterion([]), null);
  });
});
