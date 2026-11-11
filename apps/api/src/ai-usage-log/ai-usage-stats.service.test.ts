import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { AiUsageStatsService } from './ai-usage-stats.service';
import type { AiUsageLogEntry } from './ai-usage-log.types';

type Pipeline = Array<Record<string, unknown>>;

function matchValue(operator: unknown, value: Date | string): boolean {
  if (operator === null || operator === undefined || typeof operator !== 'object') {
    return operator === value;
  }
  if (Array.isArray(operator)) {
    throw new Error('unsupported $match array condition');
  }
  const ops = operator as Record<string, unknown>;
  const keys = Object.keys(ops);
  if (keys.length === 0) {
    throw new Error('unsupported $match empty condition');
  }
  for (const [key, bound] of Object.entries(ops)) {
    if (key === '$gte' && value < (bound as Date | string)) return false;
    if (key === '$lte' && value > (bound as Date | string)) return false;
    if (key !== '$gte' && key !== '$lte') {
      throw new Error(`unsupported $match operator: ${key}`);
    }
  }
  return true;
}

type GroupedRow = {
  _id: { date: string; model: string };
  callCount: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
};

type PipelineRow = AiUsageLogEntry | GroupedRow;

function evaluatePipeline(rows: AiUsageLogEntry[], pipeline: Pipeline): PipelineRow[] {
  let current: PipelineRow[] = [...rows];
  for (const stage of pipeline) {
    const [kind, spec] = Object.entries(stage)[0] as [string, unknown];
    if (kind === '$match') {
      const criteria = spec as Record<string, unknown>;
      for (const [field, condition] of Object.entries(criteria)) {
        if (typeof condition !== 'object' || condition === null || Array.isArray(condition)) {
          continue;
        }
        for (const key of Object.keys(condition as Record<string, unknown>)) {
          if (key !== '$gte' && key !== '$lte') {
            throw new Error(`unexpected $match operator on ${field}: ${key}`);
          }
        }
      }
      current = current.filter((row) => {
        for (const [field, condition] of Object.entries(criteria)) {
          const value = (row as unknown as Record<string, unknown>)[field];
          if (!matchValue(condition, value as Date | string)) return false;
        }
        return true;
      });
    } else if (kind === '$group') {
      const specObj = spec as {
        _id: Record<string, unknown>;
        callCount: { $sum: 1 };
        promptTokens: { $sum: '$promptTokens' };
        completionTokens: { $sum: '$completionTokens' };
        totalTokens: { $sum: '$totalTokens' };
      };
      const idFields = Object.entries(specObj._id);
      for (const [field, expr] of idFields) {
        const isDateToString =
          typeof expr === 'object' &&
          expr !== null &&
          Object.keys(expr)[0] === '$dateToString';
        const isFieldRef = typeof expr === 'string' && expr === `$${field}`;
        if (!isDateToString && !isFieldRef) {
          throw new Error(`unsupported $group._id expression: ${JSON.stringify(expr)}`);
        }
      }
      const groups = new Map<
        string,
        { date: string; model: string; callCount: number; promptTokens: number; completionTokens: number; totalTokens: number }
      >();
      for (const row of current) {
        if (!('createdAt' in row)) {
          throw new Error('$group must run over raw ai_usage_logs documents');
        }
        const date = row.createdAt.toISOString().slice(0, 10);
        const model = row.model;
        const key = `${date}::${model}`;
        if (!groups.has(key)) {
          groups.set(key, { date, model, callCount: 0, promptTokens: 0, completionTokens: 0, totalTokens: 0 });
        }
        const group = groups.get(key)!;
        group.callCount += 1;
        group.promptTokens += row.promptTokens;
        group.completionTokens += row.completionTokens;
        group.totalTokens += row.totalTokens;
      }
      current = Array.from(groups.values()).map<GroupedRow>((group) => ({
        _id: { date: group.date, model: group.model },
        callCount: group.callCount,
        promptTokens: group.promptTokens,
        completionTokens: group.completionTokens,
        totalTokens: group.totalTokens,
      }));
    } else if (kind === '$sort') {
      const specObj = spec as { '_id.date': number };
      for (const field of Object.keys(specObj)) {
        if (field !== '_id.date') {
          throw new Error(`unsupported $sort key: ${field}`);
        }
      }
      current.sort((a, b) => {
        const aDate = (a as unknown as { _id: { date: string } })._id.date;
        const bDate = (b as unknown as { _id: { date: string } })._id.date;
        return bDate.localeCompare(aDate);
      });
    } else {
      throw new Error(`unsupported aggregation stage: ${kind}`);
    }
  }
  return current;
}

function createStatsHarness(fixtures: AiUsageLogEntry[]) {
  const capturedPipelines: Pipeline[] = [];
  const dbStub = {
    collection(name: string) {
      if (name !== 'ai_usage_logs') {
        throw new Error(`unexpected collection: ${name}`);
      }
      return {
        aggregate(pipeline: Pipeline) {
          capturedPipelines.push(JSON.parse(JSON.stringify(pipeline)) as Pipeline);
          return {
            async toArray() {
              return evaluatePipeline(fixtures, pipeline);
            },
          };
        },
      };
    },
  };
  return { service: new AiUsageStatsService(dbStub as never), capturedPipelines };
}

function entryFixture(overrides: Partial<AiUsageLogEntry> = {}): AiUsageLogEntry {
  return {
    userId: 'user-1',
    type: 'grading',
    model: 'gpt-6-luna',
    promptTokens: 0,
    completionTokens: 0,
    totalTokens: 0,
    latencyMs: 0,
    success: true,
    createdAt: new Date('2026-11-11T10:00:00.000Z'),
    ...overrides,
  };
}

describe('AiUsageStatsService.getStats aggregation', () => {
  const fixtures: AiUsageLogEntry[] = [
    entryFixture({ type: 'grading', promptTokens: 300_000, completionTokens: 100_000, totalTokens: 400_000 }),
    entryFixture({ type: 'extraction', success: true, promptTokens: 150_000, completionTokens: 40_000, totalTokens: 190_000 }),
    entryFixture({
      type: 'extraction',
      success: false,
      failureCode: 'empty_response',
      error: 'No text could be extracted',
      promptTokens: 50_000,
      completionTokens: 60_000,
      totalTokens: 110_000,
    }),
    entryFixture({
      userId: 'user-2',
      type: 'extraction',
      model: 'gpt-5.6-luna',
      createdAt: new Date('2026-11-10T09:00:00.000Z'),
      promptTokens: 10_000,
      completionTokens: 5_000,
      totalTokens: 15_000,
    }),
    entryFixture({
      userId: 'user-3',
      type: 'entry-test',
      model: 'gpt-5.4-mini',
      createdAt: new Date('2026-11-11T11:00:00.000Z'),
      promptTokens: 1_000,
      completionTokens: 2_000,
      totalTokens: 3_000,
    }),
  ];

  it('rolls up extraction rows (success and billed empty_response failures) with grading rows per date and model', async () => {
    const { service, capturedPipelines } = createStatsHarness(fixtures);

    const result = await service.getStats();

    assert.equal(capturedPipelines.length, 1);
    assert.equal(capturedPipelines[0].length, 2);
    assert.deepEqual(capturedPipelines[0][0], {
      $group: {
        _id: {
          date: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
          model: '$model',
        },
        callCount: { $sum: 1 },
        promptTokens: { $sum: '$promptTokens' },
        completionTokens: { $sum: '$completionTokens' },
        totalTokens: { $sum: '$totalTokens' },
      },
    });
    assert.deepEqual(capturedPipelines[0][1], { $sort: { '_id.date': -1 } });

    const byKey = new Map(result.stats.map((row) => [`${row.date}::${row.model}`, row]));
    assert.equal(result.stats.length, 3);

    const gpt6Luna = byKey.get('2026-11-11::gpt-6-luna');
    assert.ok(gpt6Luna);
    assert.equal(gpt6Luna.callCount, 3);
    assert.equal(gpt6Luna.promptTokens, 500_000);
    assert.equal(gpt6Luna.completionTokens, 200_000);
    assert.equal(gpt6Luna.totalTokens, 700_000);
    assert.ok(Math.abs(gpt6Luna.estimatedCostUsd - 0.15) < 1e-9);

    const gpt56Luna = byKey.get('2026-11-10::gpt-5.6-luna');
    assert.ok(gpt56Luna);
    assert.equal(gpt56Luna.callCount, 1);
    assert.ok(Math.abs(gpt56Luna.estimatedCostUsd - 0.008) < 1e-9);

    const gpt54Mini = byKey.get('2026-11-11::gpt-5.4-mini');
    assert.ok(gpt54Mini);
    assert.ok(Math.abs(gpt54Mini.estimatedCostUsd - 0.00975) < 1e-9);

    assert.equal(result.totals.callCount, 5);
    assert.equal(result.totals.totalTokens, 718_000);
    assert.ok(Math.abs(result.totals.estimatedCostUsd - 0.16775) < 1e-9);
    assert.deepEqual(result.stats.map((row) => row.date), ['2026-11-11', '2026-11-11', '2026-11-10']);
  });

  it('emits $match with only createdAt and model keys when filtering, and never a type or success filter', async () => {
    const { service, capturedPipelines } = createStatsHarness(fixtures);

    await service.getStats(
      '2026-11-11T00:00:00.000Z',
      '2026-11-11T23:59:59.999Z',
      'gpt-6-luna',
    );

    const matchStage = capturedPipelines[0][0] as {
      $match: Record<string, unknown>;
    };
    assert.deepEqual(Object.keys(matchStage.$match), ['createdAt', 'model']);
    const createdAtFilter = matchStage.$match.createdAt as {
      $gte: { toString(): string };
      $lte: { toString(): string };
    };
    assert.equal(createdAtFilter.$gte.toString(), '2026-11-11T00:00:00.000Z');
    assert.equal(createdAtFilter.$lte.toString(), '2026-11-11T23:59:59.999Z');
    assert.equal(matchStage.$match.model, 'gpt-6-luna');
  });

  it('canary: the fake aggregate pipeline evaluator applies scalar filters and excludes non-matching rows', () => {
    const rows = evaluatePipeline(fixtures, [{ $match: { success: false } }]);

    assert.equal(rows.length, 1);
    const [failedRow] = rows;
    if (!('success' in failedRow)) assert.fail('expected raw document');
    assert.equal(failedRow.success, false);
    assert.equal(failedRow.failureCode, 'empty_response');

    const gradingOnly = evaluatePipeline(fixtures, [{ $match: { type: 'grading' } }]);
    assert.equal(gradingOnly.length, 1);
    const [gradingRow] = gradingOnly;
    if (!('type' in gradingRow)) assert.fail('expected raw document');
    assert.equal(gradingRow.type, 'grading');
  });
});
