import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildWritingStreak, getStreakWeek } from '../src/shared/writing-streak.js';

/** Wednesday 30 December 2026, 10:00 in Vietnam. Its week began on Monday 28 December. */
const NOW = new Date('2026-12-30T03:00:00.000Z');
const THIS_WEEK = getStreakWeek(NOW);

/** Weeks counted back from this one: 0 is this week. */
const streakOf = (...weeksAgo: number[]) =>
  buildWritingStreak(weeksAgo.map((ago) => ({ week: THIS_WEEK - ago, submissionId: `essay-${ago}` })), NOW);

describe('getStreakWeek', () => {
  it('changes on Monday 00:00 Vietnam time', () => {
    const sundayNight = getStreakWeek(new Date('2026-12-27T16:59:59.999Z'));
    const mondayMidnight = getStreakWeek(new Date('2026-12-27T17:00:00.000Z'));
    assert.equal(mondayMidnight, sundayNight + 1);
    assert.equal(mondayMidnight, THIS_WEEK);
    assert.equal(getStreakWeek(new Date('2027-01-03T16:59:59.999Z')), THIS_WEEK);
  });
});

describe('buildWritingStreak', () => {
  it('is empty for a learner who has not written', () => {
    const streak = streakOf();
    assert.deepEqual(
      [streak.currentWeeks, streak.longestWeeks, streak.previousWeeks, streak.isThisWeekDone, streak.thisWeekSubmissionId],
      [0, 0, 0, false, null],
    );
  });

  it('counts this week as soon as it is kept', () => {
    const streak = streakOf(0, 1, 2);
    assert.equal(streak.currentWeeks, 3);
    assert.equal(streak.isThisWeekDone, true);
    assert.equal(streak.thisWeekSubmissionId, 'essay-0');
  });

  it('does not break while this week is still open', () => {
    const streak = streakOf(1, 2, 3);
    assert.equal(streak.currentWeeks, 3);
    assert.equal(streak.isThisWeekDone, false);
    assert.equal(streak.previousWeeks, 0);
  });

  it('goes back to zero after a missed week and keeps the record', () => {
    const streak = streakOf(2, 3, 5, 6, 7, 8);
    assert.equal(streak.currentWeeks, 0);
    assert.equal(streak.previousWeeks, 2);
    assert.equal(streak.longestWeeks, 4);
  });

  it('starts again from one after a missed week', () => {
    const streak = streakOf(0, 2, 3);
    assert.equal(streak.currentWeeks, 1);
    assert.equal(streak.previousWeeks, 0);
    assert.equal(streak.longestWeeks, 2);
  });

  it('is a record only when longer than every earlier run', () => {
    assert.equal(streakOf(0, 1, 3).isRecord, true);
    assert.equal(streakOf(0, 1, 3, 4).isRecord, false);
    assert.equal(streakOf(0).isRecord, true);
    assert.equal(streakOf(2).isRecord, false);
    assert.equal(streakOf().isRecord, false);
  });

  it('lists the last eight weeks by their Monday, this week last', () => {
    const { recentWeeks } = streakOf(0, 1, 3);
    assert.deepEqual(recentWeeks.map(({ startDate }) => startDate), [
      '2026-11-09', '2026-11-16', '2026-11-23', '2026-11-30', '2026-12-07', '2026-12-14', '2026-12-21', '2026-12-28',
    ]);
    assert.deepEqual(recentWeeks.map(({ isDone }) => isDone), [false, false, false, false, true, false, true, true]);
  });

  it('says when this week closes', () => {
    assert.equal(streakOf().weekEndsAt, '2027-01-03T17:00:00.000Z');
  });

  it('leaves out weeks that have not come yet', () => {
    assert.equal(streakOf(-1).longestWeeks, 0);
  });
});
