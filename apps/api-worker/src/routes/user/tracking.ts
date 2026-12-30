import { eq } from 'drizzle-orm';
import { Hono } from 'hono';
import type {
  BandHistoryItem,
  CriteriaProgressItem,
  CriterionErrorBreakdownItem,
  ErrorBreakdownItem,
  TrackingCriterion,
  TrackingProgressResponse,
} from '@writebuddy/contracts';
import { userProgressStats } from '@writebuddy/db-d1';
import { createAuthMiddleware } from '../../middleware/auth';
import { safeParseJsonObject } from '../../services/grading-payload-mapper';
import { getUserSettings } from '../../services/user-settings-service';
import { getWritingStreak } from '../../services/writing-streak-service';
import type { AppEnv, WorkerDeps } from '../../types';
import { requireUserId } from './request-helpers';

const CANONICAL_CRITERIA: readonly TrackingCriterion[] = [
  'taskResponse',
  'coherenceCohesion',
  'lexicalResource',
  'grammaticalRange',
];

function zeroCriterionBreakdown(): CriterionErrorBreakdownItem[] {
  return CANONICAL_CRITERIA.map((criterion) => ({
    criterion,
    count: 0,
    percentage: 0,
    trend: 'stable',
    topCategories: [],
  }));
}

function computeTargetProgress(targetBand: number | null, overallBand: number | null): number {
  if (targetBand && targetBand > 4 && overallBand !== null) {
    return Math.min(((overallBand - 4) / (targetBand - 4)) * 100, 100);
  }
  return 0;
}

export function createTrackingRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const auth = createAuthMiddleware(deps);

  router.get('/tracking/progress', auth, async (c) => {
    const userId = requireUserId(c);
    const db = c.get('db');

    const [statsRows, settings] = await Promise.all([
      db
        .select()
        .from(userProgressStats)
        .where(eq(userProgressStats.userId, userId))
        .limit(1),
      getUserSettings(db, userId),
    ]);

    const row = statsRows[0];
    const targetBand = settings.targetBand;

    if (!row) {
      if (c.env.EVENTS_QUEUE) {
        try {
          await c.env.EVENTS_QUEUE.send({ type: 'tracking.recompute', userId });
        } catch (err) {
          console.warn(
            `[tracking] Failed to enqueue recompute for ${userId}:`,
            err instanceof Error ? err.message : String(err),
          );
        }
      }

      const emptyResponse: TrackingProgressResponse = {
        overallBand: null,
        bandImprovement: 0,
        totalSubmissions: 0,
        totalErrors: 0,
        errorReduction: 0,
        targetBand,
        targetProgress: 0,
        errorBreakdown: [],
        criterionErrorBreakdown: zeroCriterionBreakdown(),
        bandHistory: [],
        criteriaProgress: [],
      };
      return c.json(emptyResponse, 200);
    }

    const parsed = safeParseJsonObject(row.statsJson);
    const overallBand =
      parsed.overallBand === null ? null : row.overallBand;

    const response: TrackingProgressResponse = {
      overallBand,
      bandImprovement: row.bandImprovement,
      totalSubmissions: typeof parsed.totalSubmissions === 'number' ? parsed.totalSubmissions : 0,
      totalErrors: typeof parsed.totalErrors === 'number' ? parsed.totalErrors : 0,
      errorReduction: typeof parsed.errorReduction === 'number' ? parsed.errorReduction : 0,
      targetBand,
      targetProgress: computeTargetProgress(targetBand, overallBand),
      errorBreakdown: Array.isArray(parsed.errorBreakdown)
        ? (parsed.errorBreakdown as ErrorBreakdownItem[])
        : [],
      criterionErrorBreakdown: Array.isArray(parsed.criterionErrorBreakdown)
        ? (parsed.criterionErrorBreakdown as CriterionErrorBreakdownItem[])
        : zeroCriterionBreakdown(),
      bandHistory: Array.isArray(parsed.bandHistory)
        ? (parsed.bandHistory as BandHistoryItem[])
        : [],
      criteriaProgress: Array.isArray(parsed.criteriaProgress)
        ? (parsed.criteriaProgress as CriteriaProgressItem[])
        : [],
    };

    return c.json(response, 200);
  });

  router.get('/tracking/streak', auth, async (c) => {
    const now = deps?.now ? deps.now() : new Date();
    return c.json(await getWritingStreak(c.get('db'), requireUserId(c), now), 200);
  });

  return router;
}
