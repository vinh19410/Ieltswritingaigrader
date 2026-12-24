import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import type { LeaderboardEntry, SubmissionListItem, TrackingProgressResponse } from "@writebuddy/contracts";
import enTracking from "../src/i18n/locales/en/tracking.json" with { type: "json" };
import viCommon from "../src/i18n/locales/vi/common.json" with { type: "json" };
import viProgress from "../src/i18n/locales/vi/progress.json" with { type: "json" };
import viTracking from "../src/i18n/locales/vi/tracking.json" with { type: "json" };
import { ErrorTracking, TrendIndicator } from "../src/app/components/ErrorTracking.tsx";
import { SubmissionHistoryList } from "../src/app/components/submission-history-list.tsx";
import {
  leaderboardQueryOptions,
  submissionsQueryOptions,
  trackingProgressQueryOptions,
} from "../src/app/server-state-query-options.ts";
import { Route as LeaderboardRoute } from "../src/routes/_app/leaderboard.tsx";
import { Route as HistoryRoute } from "../src/routes/_app/submissions.index.tsx";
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
  const i18n = await createTestI18n(lng);
  i18n.addResourceBundle("vi", "tracking", viTracking);
  i18n.addResourceBundle("en", "tracking", enTracking);
  return renderUnderRoot(Page, i18n, client);
}

const count = (html: string, pattern: RegExp) => html.match(new RegExp(pattern, "g"))?.length ?? 0;

const DATES = ["2026-12-01T08:00:00.000Z", "2026-12-10T08:00:00.000Z", "2026-12-20T08:00:00.000Z"];

function progress(essays: number, over: Partial<TrackingProgressResponse> = {}): TrackingProgressResponse {
  const dates = DATES.slice(0, essays);
  const submissions = dates.map((date, i) => ({ date, band: 5.5 + i * 0.5 }));
  return {
    overallBand: essays ? 5 + essays * 0.5 : null,
    bandImprovement: essays > 1 ? 1 : 0,
    totalSubmissions: essays,
    totalErrors: essays * 10,
    errorReduction: 0,
    targetBand: 7.5,
    targetProgress: 87,
    errorBreakdown: essays ? [{ category: "Mạo từ", count: 9, percentage: 30, trend: "up" }] : [],
    criterionErrorBreakdown: [
      {
        criterion: "grammaticalRange",
        count: essays * 9,
        percentage: 90,
        trend: "up",
        topCategories: [{ category: "Mạo từ", count: 9 }],
      },
    ],
    bandHistory: submissions,
    criteriaProgress: ["TR", "CC", "LR", "GRA"].map((name) => ({ name, submissions })),
    ...over,
  };
}

const ESSAY: SubmissionListItem = {
  id: "essay-1",
  questionSnippet: "Some people think children should learn to code.",
  task: "task2",
  type: "opinion",
  overallBand: 6.5,
  taskResponse: 7,
  coherenceCohesion: 6.5,
  lexicalResource: 6,
  grammaticalRange: 5.5,
  wordCount: 268,
  submittedAt: "2026-12-20T08:00:00.000Z",
};
const essays = (total: number, page = 1, limit = 10) => ({
  items: Array.from({ length: Math.min(limit, Math.max(0, total - (page - 1) * limit)) }, (_, i) => ({
    ...ESSAY,
    id: `essay-${page}-${i}`,
  })),
  total,
  page,
  limit,
  totalPages: Math.ceil(total / limit),
});

const trackingSeed = (data?: TrackingProgressResponse): Seed => ({ key: trackingProgressQueryOptions().queryKey, data });
const recentSeed = (total: number): Seed => ({ key: submissionsQueryOptions(1, 5).queryKey, data: essays(total, 1, 5) });

describe("progress page", () => {
  it("shows one empty state and no chart before the first essay", async () => {
    const html = await render(ErrorTracking, [trackingSeed(progress(0))]);
    assert.equal(count(html, /data-slot="state-panel"/), 1);
    assert.ok(html.includes(viTracking.empty.title));
    assert.match(html, /href="\/questions"/);
    assert.doesNotMatch(html, /<table|recharts|role="tab"/);
  });

  it("shows a single point and no made-up change after one essay", async () => {
    const html = await render(ErrorTracking, [trackingSeed(progress(1)), recentSeed(1)]);
    assert.equal(count(html, /<th scope="row">/), 1);
    assert.match(html, /<td>5\.5<\/td>/);
    assert.ok(html.includes(viTracking.stats.firstEssay));
    assert.doesNotMatch(html, /so với bài đầu tiên/);
  });

  it("offers to set a target instead of showing a zero", async () => {
    const html = await render(ErrorTracking, [
      trackingSeed(progress(3, { targetBand: null, targetProgress: 0 })),
      recentSeed(3),
    ]);
    assert.match(html, new RegExp(`href="/profile"[^>]*>${viTracking.stats.setTarget}<`));
    assert.doesNotMatch(html, /role="progressbar"|Mục tiêu \d|>0%/);
  });

  it("shows the target, the tabs and the latest essays", async () => {
    const html = await render(ErrorTracking, [trackingSeed(progress(3)), recentSeed(8)]);
    assert.ok(html.includes("Mục tiêu 7.5") && html.includes("87%"));
    assert.ok(html.includes("+1.0 so với bài đầu tiên"));
    for (const tab of Object.values(viTracking.tabs)) assert.ok(html.includes(tab), tab);
    assert.equal(count(html, /href="\/submissions\/essay-/), 5);
    assert.match(html, new RegExp(`href="/submissions"[^>]*>${viTracking.recent.viewAll}<`));
  });

  it("says whether errors per essay went down or up", async () => {
    const down = await render(ErrorTracking, [trackingSeed(progress(3, { errorReduction: 24.4 })), recentSeed(3)]);
    assert.match(down, /text-success-soft-foreground">Số lỗi mỗi bài giảm 24%/);
    const up = await render(ErrorTracking, [trackingSeed(progress(3, { errorReduction: -12 })), recentSeed(3)]);
    assert.match(up, /text-danger-soft-foreground">Số lỗi mỗi bài tăng 12%/);
  });

  it("offers a retry when loading fails", async () => {
    const html = await render(ErrorTracking, [trackingSeed()]);
    assert.match(html, /role="alert"/);
    assert.ok(html.includes(viTracking.error));
  });

  it("keeps the progress on screen when only the latest essays fail", async () => {
    const html = await render(ErrorTracking, [
      trackingSeed(progress(3)),
      { key: submissionsQueryOptions(1, 5).queryKey },
    ]);
    assert.ok(html.includes(viTracking.recent.error) && html.includes("Mục tiêu 7.5"));
  });
});

describe("error trend", () => {
  const cases = [
    ["up", "Tăng", "Rising", "text-danger-soft-foreground"],
    ["down", "Giảm", "Falling", "text-success-soft-foreground"],
    ["stable", "Ổn định", "Stable", "text-muted-foreground"],
  ] as const;

  for (const [trend, vi, en, color] of cases) {
    it(`shows "${trend}" as "${vi}" in its own colour`, async () => {
      const Page = () => <TrendIndicator trend={trend} />;
      const html = await render(Page);
      assert.match(html, new RegExp(`class="[^"]*${color}[^"]*"><svg[^>]*aria-hidden="true".*</svg>${vi}</span>`));
      assert.ok((await render(Page, [], "en")).includes(`${en}</span>`));
    });
  }
});

describe("submission history", () => {
  const History = HistoryRoute.options.component as () => React.ReactNode;
  const key = submissionsQueryOptions(1, 10).queryKey;

  it("shows the task, type, date, words, four bands and the overall band", async () => {
    const html = await render(History, [{ key, data: essays(1) }]);
    const text = html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
    assert.match(text, /Task 2 Opinion.* 20 thg 12, 2026 .*268 từ/);
    assert.match(text, /Band tổng 6\.5/);
    assert.match(text, /TR 7\.0.*CC 6\.5.*LR 6\.0.*GRA 5\.5/);
    assert.doesNotMatch(html, new RegExp(viCommon.pagination.next));
  });

  it("offers a question to write when there are no essays", async () => {
    const html = await render(History, [{ key, data: essays(0) }]);
    assert.ok(html.includes(viProgress.history.empty.title));
    assert.match(html, /href="\/questions"/);
  });

  it("offers a retry when loading fails", async () => {
    const html = await render(History, [{ key }]);
    assert.match(html, /role="alert"/);
    assert.ok(html.includes(viProgress.history.error));
  });

  it("uses the caller's own link for each row and stops at the last page", async () => {
    const html = await render(() => (
      <SubmissionHistoryList
        data={essays(12, 2)}
        onPageChange={() => {}}
        renderItemLink={(item, content) => <a href={`/admin/${item.id}`}>{content}</a>}
      />
    ));
    assert.equal(count(html, /href="\/admin\/essay-2-/), 2);
    assert.doesNotMatch(html, /href="\/submissions/);
    assert.ok(html.includes("Trang 2 / 2"));
    assert.match(html, /<button[^>]*disabled=""[^>]*>Tiếp/);
  });
});

describe("leaderboard", () => {
  const Leaderboard = LeaderboardRoute.options.component as () => React.ReactNode;
  const key = leaderboardQueryOptions("highest_band", "monthly", "all", 0).queryKey;
  const entry = (rank: number): LeaderboardEntry => ({
    rank,
    userId: `user-${rank}`,
    displayName: `Learner ${rank}`,
    avatarUrl: null,
    value: 7,
    totalSubmissions: 4,
  });
  const board = (you: LeaderboardEntry | null, total = 3) => ({
    entries: Array.from({ length: Math.min(total, 20) }, (_, i) => entry(i + 1)),
    currentUser: you,
    total,
  });

  it("names every tab and filter and marks the reader's own row", async () => {
    const html = await render(Leaderboard, [{ key, data: board(entry(2)) }]);
    for (const tab of Object.values(viCommon.leaderboard.tabs)) assert.ok(html.includes(tab), tab);
    assert.match(html, /aria-label="Khoảng thời gian"/);
    assert.match(html, /aria-label="Dạng bài"/);
    // Once in the table and once in the phone cards.
    assert.equal(count(html, />Bạn</), 2);
    assert.match(html, /<tr[^>]*bg-brand-soft[^>]*>.*?Learner 2/);
    assert.ok(!html.includes(viProgress.leaderboard.yourRank));
    assert.doesNotMatch(html, /🥇|🥈|🥉/u);
  });

  it("shows the reader's rank below the page when they are not on it", async () => {
    const html = await render(Leaderboard, [{ key, data: board(entry(34), 41) }]);
    assert.ok(html.includes(viProgress.leaderboard.yourRank) && html.includes("Learner 34"));
    assert.ok(html.includes("Trang 1 / 3"));
  });

  it("shows an empty period and a failed load differently", async () => {
    const empty = await render(Leaderboard, [{ key, data: board(null, 0) }]);
    assert.ok(empty.includes(viCommon.leaderboard.empty.title));
    assert.doesNotMatch(empty, /<table|role="alert"/);

    const failed = await render(Leaderboard, [{ key }]);
    assert.match(failed, /role="alert"/);
    assert.ok(failed.includes(viCommon.leaderboard.error));
  });
});
