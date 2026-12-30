import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QueryClient } from "@tanstack/react-query";
import type { WritingStreakResponse } from "@writebuddy/contracts";
import { StreakCard } from "../src/app/components/streak/streak-card.tsx";
import { StreakChip } from "../src/app/components/streak/streak-badge.tsx";
import {
  getCelebrationCopy,
  getStreakCardCopy,
  getStreakDaysLeft,
} from "../src/app/components/streak/streak-copy.ts";
import { StreakResult } from "../src/app/components/streak/streak-result.tsx";
import { writingStreakQueryOptions } from "../src/app/server-state-query-options.ts";
import { createTestI18n, renderUnderRoot } from "./render-under-root.tsx";

const DAY_MS = 86_400_000;

/** Weeks from oldest to this one, `x` for a kept week. */
function streakOf(currentWeeks: number, longestWeeks: number, weeks: string, extra: Partial<WritingStreakResponse> = {}): WritingStreakResponse {
  return {
    currentWeeks,
    longestWeeks,
    previousWeeks: 0,
    isRecord: false,
    isThisWeekDone: weeks.endsWith("x"),
    thisWeekSubmissionId: weeks.endsWith("x") ? "essay-1" : null,
    weekEndsAt: new Date(Date.now() + 3.5 * DAY_MS).toISOString(),
    minWords: { task1: 150, task2: 250 },
    recentWeeks: [...weeks].map((week, index) => ({
      startDate: new Date(Date.UTC(2026, 11, 28 - 7 * (weeks.length - 1 - index))).toISOString().slice(0, 10),
      isDone: week === "x",
    })),
    ...extra,
  };
}

const OPEN = streakOf(4, 6, "xx.xxxx.");
const KEPT = streakOf(5, 6, "xx.xxxxx");

async function render(ui: React.ReactNode, streak?: WritingStreakResponse | "error", lng: "vi" | "en" = "vi") {
  const client = new QueryClient({ defaultOptions: { queries: { retryOnMount: false } } });
  const { queryKey } = writingStreakQueryOptions();
  if (streak === "error") {
    client.getQueryCache().build(client, { queryKey }).setState({ status: "error", error: new Error("offline") });
  } else if (streak) {
    client.setQueryData(queryKey, streak);
  }
  const html = await renderUnderRoot(() => <div data-testid="page">{ui}</div>, await createTestI18n(lng), client);
  return html.slice(html.indexOf('<div data-testid="page">'));
}

const card = <StreakCard onWrite={() => {}} />;

describe("streak card", () => {
  it("sleeps and asks for an essay until this week is kept", async () => {
    const html = await render(card, OPEN);
    assert.match(html, /data-pose="sleep"/);
    assert.match(html, /Viết 1 bài tuần này để giữ chuỗi/);
    assert.match(html, /Còn 4 ngày/);
    assert.match(html, /150 từ \(Task 1\) hoặc 250 từ \(Task 2\)/);
    assert.match(html, /<button[^>]*>Viết bài tuần này</);
  });

  it("burns and stops asking once this week is kept", async () => {
    const html = await render(card, KEPT);
    assert.match(html, /data-pose="fire"/);
    assert.match(html, /Tuần này đã xong/);
    assert.match(html, /Thêm 1 tuần nữa là bằng kỷ lục 6 tuần/);
    assert.doesNotMatch(html, /<button/);
  });

  it("wakes the cat on the last day", async () => {
    const html = await render(card, { ...OPEN, weekEndsAt: new Date(Date.now() + DAY_MS / 2).toISOString() });
    assert.match(html, /data-pose="neutral"/);
    assert.match(html, /Ngày cuối để giữ chuỗi 4 tuần/);
  });

  it("names every week in words, by its Monday", async () => {
    const html = await render(card, OPEN);
    assert.match(html, /Tuần từ 23\/11: chưa viết/);
    assert.match(html, /Tuần từ 21\/12: đã viết/);
    assert.match(html, /Tuần này: chưa viết/);
  });

  it("keeps its place while loading, and offers a retry when it fails", async () => {
    assert.match(await render(card), /aria-busy="true"/);
    const failed = await render(card, "error");
    assert.match(failed, /Không tải được chuỗi tuần/);
    assert.match(failed, /<button[^>]*>Thử lại</);
  });

  it("uses the singular in English", async () => {
    assert.match(await render(card, streakOf(1, 3, ".......x"), "en"), />week in a\u00a0row</);
    assert.match(await render(card, KEPT, "en"), />weeks in a\u00a0row</);
  });
});

describe("streak copy", () => {
  it("counts today as a day left and never goes below it", () => {
    const now = Date.parse("2026-12-30T03:00:00.000Z");
    assert.equal(getStreakDaysLeft("2027-01-03T17:00:00.000Z", now), 5);
    assert.equal(getStreakDaysLeft("2027-01-03T17:00:00.000Z", Date.parse("2027-01-03T16:59:00.000Z")), 1);
    assert.equal(getStreakDaysLeft("2027-01-03T17:00:00.000Z", Date.parse("2027-01-04T03:00:00.000Z")), 1);
  });

  it("tells a lost streak from one that never started", async () => {
    const t = (await createTestI18n("vi")).getFixedT("vi", "streak");
    const lost = getStreakCardCopy(t, streakOf(0, 6, "x.xxxx..", { previousWeeks: 4 }), 1);
    assert.equal(lost.title, "Viết 1 bài để nhóm lại lửa");
    assert.equal(lost.description, "Chuỗi trước dài 4 tuần. Kỷ lục 6 tuần vẫn được giữ.");
    assert.equal(getStreakCardCopy(t, streakOf(0, 0, "........"), 1).title, "Viết 1 bài để thắp lửa");
  });

  it("celebrates a first week, a new start and a record in their own words", async () => {
    const t = (await createTestI18n("vi")).getFixedT("vi", "streak");
    assert.equal(getCelebrationCopy(t, streakOf(1, 1, ".......x", { isRecord: true })).title, "Lửa đã được thắp");
    assert.equal(getCelebrationCopy(t, streakOf(1, 4, "xxxx...x")).title, "Lửa đã cháy lại");
    assert.equal(getCelebrationCopy(t, streakOf(7, 7, ".xxxxxxx", { isRecord: true })).description, "Kỷ lục mới của bạn!");
    assert.equal(getCelebrationCopy(t, KEPT).title, "tuần liên tiếp");
  });
});

describe("streak chip and result", () => {
  it("shows the streak next to the logo, dimmed until this week is kept", async () => {
    assert.match(await render(<StreakChip />, KEPT), /Chuỗi 5 tuần, tuần này đã viết/);
    assert.match(await render(<StreakChip />, OPEN), /grayscale/);
  });

  it("shows nothing without a streak to show", async () => {
    for (const streak of [undefined, "error", streakOf(0, 0, "........")] as const) {
      assert.doesNotMatch(await render(<StreakChip />, streak), /<img/);
    }
  });

  it("shows the kept streak above the result", async () => {
    assert.match(await render(<StreakResult submissionIds={["essay-1"]} />, KEPT), /Chuỗi 5 tuần/);
  });

  it("says how long an essay has to be when none has counted", async () => {
    const html = await render(<StreakResult submissionIds={["essay-1"]} />, OPEN);
    assert.match(html, /chưa có bài nào được tính vào chuỗi/);
    assert.match(html, /250 từ \(Task 2\)/);
  });

  it("leaves the result alone when the streak is unavailable", async () => {
    assert.doesNotMatch(await render(<StreakResult submissionIds={["essay-1"]} />, "error"), /chuỗi/i);
  });
});
