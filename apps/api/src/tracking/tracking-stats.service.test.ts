import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { TrackingStatsService } from './tracking-stats.service';

// Minimal grading result factory for unit tests
function makeResult(overrides: Record<string, unknown> = {}) {
  return {
    overallBand: 6,
    gradedAt: new Date('2024-01-01'),
    errors: [],
    taskResponse: { band: 6 },
    coherenceCohesion: { band: 6 },
    lexicalResource: { band: 6 },
    grammaticalRange: { band: 6 },
    ...overrides,
  };
}

describe('TrackingStatsService', () => {
  it('reruns recompute when a grading event arrives during an in-flight recompute', async () => {
    const service = new TrackingStatsService({} as never, {} as never);
    let callCount = 0;
    let releaseFirstRun: (() => void) | undefined;

    service.recompute = async () => {
      callCount += 1;
      if (callCount === 1) {
        await new Promise<void>((resolve) => {
          releaseFirstRun = resolve;
        });
      }
    };

    const firstRun = service.handleGradingCompleted({ userId: 'user-1' });
    assert.equal(callCount, 1);

    await service.handleGradingCompleted({ userId: 'user-1' });
    assert.equal(callCount, 1);

    releaseFirstRun?.();
    await firstRun;

    assert.equal(callCount, 2);
  });

  describe('computeCriterionBreakdown (via recompute snapshot)', () => {
    // Access private method through bracket notation for unit testing
    function getBreakdown(service: TrackingStatsService, results: unknown[]) {
      return (service as unknown as Record<string, Function>)['computeCriterionBreakdown'](results);
    }

    it('counts examples under the correct canonical criteria', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const results = [
        makeResult({
          errors: [
            {
              category: 'Grammar',
              count: 2,
              examples: [
                { criterion: 'grammaticalRange' },
                { criterion: 'grammaticalRange' },
              ],
            },
            {
              category: 'Vocabulary',
              count: 1,
              examples: [{ criterion: 'lexicalResource' }],
            },
          ],
        }),
      ];

      const breakdown = getBreakdown(service, results);
      const grammar = breakdown.find((b: { criterion: string }) => b.criterion === 'grammaticalRange');
      const lexical = breakdown.find((b: { criterion: string }) => b.criterion === 'lexicalResource');
      const task = breakdown.find((b: { criterion: string }) => b.criterion === 'taskResponse');

      assert.equal(grammar.count, 2);
      assert.equal(lexical.count, 1);
      assert.equal(task.count, 0);
    });

    it('does not guess missing or invalid criterion values', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const results = [
        makeResult({
          errors: [
            {
              category: 'Grammar',
              count: 3,
              examples: [
                { criterion: 'unknownCriterion' },
                { criterion: null },
                {},
              ],
            },
          ],
        }),
      ];

      const breakdown = getBreakdown(service, results);
      const totalCount = breakdown.reduce((s: number, b: { count: number }) => s + b.count, 0);
      assert.equal(totalCount, 0, 'no canonical counts should come from invalid criterion values');
    });

    it('returns all 4 criteria with zero counts when no results', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const breakdown = getBreakdown(service, []);

      assert.equal(breakdown.length, 4);
      for (const item of breakdown) {
        assert.equal(item.count, 0);
        assert.equal(item.percentage, 0);
        assert.equal(item.trend, 'stable');
        assert.deepEqual(item.topCategories, []);
      }
    });

    it('returns all 4 criteria when results have no errors', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const breakdown = getBreakdown(service, [makeResult(), makeResult()]);

      assert.equal(breakdown.length, 4);
      const criteria = breakdown.map((b: { criterion: string }) => b.criterion).sort();
      assert.deepEqual(criteria, [
        'coherenceCohesion',
        'grammaticalRange',
        'lexicalResource',
        'taskResponse',
      ]);
    });

    it('computes percentages from canonical criterion counts only', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const results = [
        makeResult({
          errors: [
            {
              category: 'Grammar',
              count: 2,
              examples: [
                { criterion: 'grammaticalRange' },
                { criterion: 'grammaticalRange' },
              ],
            },
            {
              category: 'Vocabulary',
              count: 2,
              examples: [
                { criterion: 'lexicalResource' },
                { criterion: 'lexicalResource' },
              ],
            },
          ],
        }),
      ];

      const breakdown = getBreakdown(service, results);
      const grammar = breakdown.find((b: { criterion: string }) => b.criterion === 'grammaticalRange');
      const lexical = breakdown.find((b: { criterion: string }) => b.criterion === 'lexicalResource');

      assert.equal(grammar.percentage, 50);
      assert.equal(lexical.percentage, 50);
    });

    it('extracts top categories per criterion sorted by count', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const results = [
        makeResult({
          errors: [
            {
              category: 'Tense',
              count: 3,
              examples: [
                { criterion: 'grammaticalRange' },
                { criterion: 'grammaticalRange' },
                { criterion: 'grammaticalRange' },
              ],
            },
            {
              category: 'Punctuation',
              count: 1,
              examples: [{ criterion: 'grammaticalRange' }],
            },
          ],
        }),
      ];

      const breakdown = getBreakdown(service, results);
      const grammar = breakdown.find((b: { criterion: string }) => b.criterion === 'grammaticalRange');

      assert.equal(grammar.topCategories[0].category, 'Tense');
      assert.equal(grammar.topCategories[0].count, 3);
      assert.equal(grammar.topCategories[1].category, 'Punctuation');
    });
  });

  describe('computeCriterionTrend (via recompute snapshot)', () => {
    function getTrend(
      service: TrackingStatsService,
      results: unknown[],
      criterion: string,
    ) {
      return (service as unknown as Record<string, Function>)['computeCriterionTrend'](results, criterion);
    }

    it('returns stable when fewer than 4 results', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const results = [makeResult(), makeResult(), makeResult()];
      assert.equal(getTrend(service, results, 'grammaticalRange'), 'stable');
    });

    it('returns up when last 3 have more examples than prior 3', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const withError = (n: number) =>
        makeResult({
          errors: [{
            category: 'Grammar',
            count: n,
            examples: Array.from({ length: n }, () => ({ criterion: 'grammaticalRange' })),
          }],
        });

      // prior 3: 1+1+1=3, last 3: 3+3+3=9
      const results = [
        withError(1), withError(1), withError(1),
        withError(3), withError(3), withError(3),
      ];
      assert.equal(getTrend(service, results, 'grammaticalRange'), 'up');
    });

    it('returns down when last 3 have fewer examples than prior 3', () => {
      const service = new TrackingStatsService({} as never, {} as never);
      const withError = (n: number) =>
        makeResult({
          errors: [{
            category: 'Grammar',
            count: n,
            examples: Array.from({ length: n }, () => ({ criterion: 'grammaticalRange' })),
          }],
        });

      // prior 3: 3+3+3=9, last 3: 1+1+1=3
      const results = [
        withError(3), withError(3), withError(3),
        withError(1), withError(1), withError(1),
      ];
      assert.equal(getTrend(service, results, 'grammaticalRange'), 'down');
    });
  });
});
