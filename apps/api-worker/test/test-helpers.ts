import {
  authUsers,
  createD1Client,
  emailLeads,
  emailLeadSources,
  essays,
  gradingResults,
  vocabularyCache,
  writingQuestions,
  writingQuestionSurfaces,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { FIXED_NOW } from './fixtures';

export function spySessionModes(baseEnv: WorkerEnv) {
  const modes: string[] = [];
  const origWithSession = baseEnv.DB.withSession?.bind(baseEnv.DB);
  const proxiedDb = new Proxy(baseEnv.DB, {
    get(target, prop, receiver) {
      if (prop === 'withSession') {
        return (mode?: string) => {
          modes.push(mode ?? 'default');
          return origWithSession ? origWithSession(mode) : target;
        };
      }
      const value = Reflect.get(target, prop, receiver);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  });
  return { modes, env: { ...baseEnv, DB: proxiedDb } as WorkerEnv };
}

export async function clearPublicTables(dbBinding: D1Database) {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.delete(writingQuestionSurfaces);
  await db.delete(writingQuestions);
  await db.delete(vocabularyCache);
  await db.delete(emailLeadSources);
  await db.delete(emailLeads);
}

export async function seedSampleQuestions(dbBinding: D1Database) {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.insert(writingQuestions).values([
    {
      id: 'q_1',
      contentHash: 'h_1',
      task: 'task2',
      type: 'agree or disagree',
      status: 'published',
      title: 'Online Study A',
      promptText: 'Prompt A',
      tagsJson: JSON.stringify(['education']),
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: FIXED_NOW,
    },
    {
      id: 'q_2',
      contentHash: 'h_2',
      task: 'task2',
      type: 'agree or disagree',
      status: 'published',
      title: 'Online Study B',
      promptText: 'Prompt B',
      tagsJson: JSON.stringify(['education', 'tech']),
      createdAt: '2026-12-19T10:00:00.000Z',
      updatedAt: FIXED_NOW,
    },
    {
      id: 'q_3',
      contentHash: 'h_3',
      task: 'task1',
      type: 'bar chart',
      status: 'published',
      title: 'Bar Chart C',
      promptText: 'Prompt C',
      sourceImageUrl: 'https://cdn.example.com/c.png',
      tagsJson: JSON.stringify(['charts']),
      createdAt: '2026-12-19T11:00:00.000Z',
      updatedAt: FIXED_NOW,
    },
    {
      id: 'q_draft',
      contentHash: 'h_draft',
      task: 'task2',
      type: 'discussion',
      status: 'draft',
      title: 'Hidden Draft',
      promptText: 'Draft prompt',
      tagsJson: '[]',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: FIXED_NOW,
    },
  ]);
}

export async function clearLeaderboardState(baseEnv: WorkerEnv) {
  const db = createD1Client(baseEnv.DB, 'first-primary');
  await db.delete(gradingResults);
  await db.delete(essays);
  await db.delete(authUsers);
  const keys = await baseEnv.LEADERBOARD_KV.list();
  await Promise.all(keys.keys.map((k) => baseEnv.LEADERBOARD_KV.delete(k.name)));
}

export async function seedGrade(
  dbBinding: D1Database,
  id: string,
  userId: string,
  task: 'task1' | 'task2',
  band: number,
  gradedAt: string,
) {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.insert(essays).values({
    id: `e_${id}`,
    userId,
    task,
    type: 'opinion',
    submittedAt: gradedAt,
    content: 'sample essay content',
    question: 'sample question',
    wordCount: 260,
  });
  await db.insert(gradingResults).values({
    id: `g_${id}`,
    userId,
    essayId: `e_${id}`,
    task,
    overallBand: band,
    trBand: band,
    ccBand: band,
    lrBand: band,
    grBand: band,
    errorSummaryJson: '{}',
    resultJson: '{}',
    gradedAt,
  });
}

/** D1 whose statements matching `pattern` fail, like an outage. */
export function breakD1(base: D1Database, pattern: RegExp): D1Database {
  const wrap = <T extends object>(target: T): T =>
    new Proxy(target, {
      get(obj, prop) {
        const value = Reflect.get(obj, prop, obj) as unknown;
        if (typeof value !== 'function') return value;
        if (prop === 'withSession') {
          return (mode?: string) => wrap(value.call(obj, mode) as object);
        }
        if (prop === 'prepare') {
          return (query: string) => {
            if (pattern.test(query)) throw new Error('D1_ERROR: simulated outage');
            return value.call(obj, query) as unknown;
          };
        }
        return value.bind(obj) as unknown;
      },
    });
  return wrap(base);
}

/** D1 that runs `action` once, just before the first statement matching `pattern` executes. */
export function interleaveD1(
  base: D1Database,
  pattern: RegExp,
  action: () => Promise<void>,
): D1Database {
  let pending: (() => Promise<void>) | null = action;
  const runAction = async () => {
    const current = pending;
    pending = null;
    await current?.();
  };
  const wrapStatement = (statement: D1PreparedStatement): D1PreparedStatement =>
    new Proxy(statement, {
      get(obj, prop) {
        const value = Reflect.get(obj, prop, obj) as unknown;
        if (typeof value !== 'function') return value;
        if (prop === 'bind') {
          return (...args: unknown[]) => wrapStatement(value.apply(obj, args) as D1PreparedStatement);
        }
        return async (...args: unknown[]) => {
          await runAction();
          return value.apply(obj, args) as unknown;
        };
      },
    });
  const wrap = <T extends object>(target: T): T =>
    new Proxy(target, {
      get(obj, prop) {
        const value = Reflect.get(obj, prop, obj) as unknown;
        if (typeof value !== 'function') return value;
        if (prop === 'withSession') {
          return (mode?: string) => wrap(value.call(obj, mode) as object);
        }
        if (prop === 'prepare') {
          return (query: string) => {
            const statement = value.call(obj, query) as D1PreparedStatement;
            return pattern.test(query) ? wrapStatement(statement) : statement;
          };
        }
        return value.bind(obj) as unknown;
      },
    });
  return wrap(base);
}
