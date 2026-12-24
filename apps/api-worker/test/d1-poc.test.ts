import { env } from 'cloudflare:test';
import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import {
  batchInsertD1,
  createD1Client,
  isD1UniqueConstraintError,
  toUtcIso24,
  users,
  writingQuestions,
} from '@writebuddy/db-d1';
import { app } from '../src/index';

const NOW = toUtcIso24('2026-12-19T12:00:00.000Z');

describe('Gate 0 D1 POC on workerd', () => {
  it('1. applies all migrations cleanly with 32 STRICT domain tables and healthy Hono endpoints', async () => {
    const { results } = await env.DB.prepare('PRAGMA table_list').all<{
      name: string;
      type: string;
      strict: number;
    }>();
    const userTables = results.filter(
      (r) => r.type === 'table' && !r.name.startsWith('sqlite_') && !r.name.startsWith('_cf_') && r.name !== 'd1_migrations',
    );
    expect(userTables.length).toBe(32);
    expect(userTables.every((t) => t.strict === 1)).toBe(true);

    const healthRes = await app.request('/health', undefined, env);
    expect(healthRes.status).toBe(200);
    expect(await healthRes.json()).toEqual({ status: 'ok', db: 'd1' });

    const versionRes = await app.request('/version', undefined, env);
    expect(versionRes.status).toBe(200);
    expect(await versionRes.json()).toEqual({
      version: '0.0.1',
      gitSha: 'local',
      buildAt: '1970-01-01T00:00:00.000Z',
    });
  });

  it('2. rejects wrong STRICT column type and non-UTC +07:00 timestamps via CHECK', async () => {
    await expect(
      env.DB.prepare('INSERT INTO user_daily_quotas (user_id, date, count, created_at) VALUES (?1, ?2, ?3, ?4)')
        .bind('u_strict', '2026-12-19', 'not-an-integer', NOW)
        .run(),
    ).rejects.toThrow();

    await expect(
      env.DB.prepare('INSERT INTO users (id, auth_user_id, tier, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, ?5)')
        .bind('u_tz', 'auth_tz', 'free', '2026-12-19T19:00:00+07:00', NOW)
        .run(),
    ).rejects.toThrow();
  });

  it('3. batchInsertD1 inserts 50 rows into 14-column table under D1 100-param ceiling', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    const rows = Array.from({ length: 50 }, (_, i) => ({
      id: `wq_${String(i).padStart(3, '0')}`,
      contentHash: `hash_${i}`,
      task: i % 2 === 0 ? 'task1' : 'task2',
      type: i % 2 === 0 ? 'bar chart' : 'opinion',
      status: 'published',
      title: `Question ${i}`,
      promptText: `Prompt body ${i}`,
      sourceUrl: `https://example.com/q/${i}`,
      sourceImageUrl: null,
      tagsJson: '[]',
      visualInventoryJson: null,
      metaJson: null,
      createdAt: NOW,
      updatedAt: NOW,
    }));

    const stats = await batchInsertD1(db, writingQuestions, rows, 14);
    expect(stats).toEqual({ statementsExecuted: 9, batchesExecuted: 1 });

    const readDb = createD1Client(env.DB, 'first-unconstrained');
    const [{ count }] = await readDb.select({ count: sql<number>`count(*)` }).from(writingQuestions);
    expect(count).toBe(50);
  });

  it('4. isD1UniqueConstraintError catches DrizzleQueryError on duplicate unique key', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(users).values({
      id: 'u_dup_1',
      authUserId: 'auth_dup',
      tier: 'free',
      createdAt: NOW,
      updatedAt: NOW,
    });

    let caught: unknown;
    try {
      await db.insert(users).values({
        id: 'u_dup_2',
        authUserId: 'auth_dup',
        tier: 'free',
        createdAt: NOW,
        updatedAt: NOW,
      });
    } catch (err) {
      caught = err;
    }
    expect(isD1UniqueConstraintError(caught, 'auth_user_id')).toBe(true);
  });

  it('5. executes atomic quota upsert with cap via ON CONFLICT ... WHERE ... RETURNING', async () => {
    const stmt = env.DB.prepare(
      `INSERT INTO user_daily_quotas (user_id, date, count, created_at)
       VALUES (?1, ?2, ?3, ?4)
       ON CONFLICT(user_id, date) DO UPDATE SET count = count + excluded.count
       WHERE count <= ?5
       RETURNING count`,
    );

    const first = await stmt.bind('u_q', '2026-12-19', 1, NOW, 2).first<{ count: number }>();
    const second = await stmt.bind('u_q', '2026-12-19', 1, NOW, 2).first<{ count: number }>();
    const third = await stmt.bind('u_q', '2026-12-19', 1, NOW, 2).first<{ count: number }>();
    const overCap = await stmt.bind('u_q', '2026-12-19', 1, NOW, 2).first<{ count: number }>();

    expect([first?.count, second?.count, third?.count, overCap]).toEqual([1, 2, 3, null]);
  });

  it('6. rolls back entire db.batch() atomically when statement 2 violates a constraint', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await expect(
      db.batch([
        db.insert(users).values({ id: 'u_batch_ok', authUserId: 'auth_batch_ok', tier: 'free', createdAt: NOW, updatedAt: NOW }),
        db.insert(users).values({ id: 'u_batch_dup', authUserId: 'auth_batch_ok', tier: 'pro', createdAt: NOW, updatedAt: NOW }),
      ]),
    ).rejects.toThrow();

    const rows = await db.select().from(users).where(eq(users.id, 'u_batch_ok'));
    expect(rows).toHaveLength(0);
  });

  it('7. filters 500 user IDs with 1 bound param via json_each(?1)', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await batchInsertD1(
      db,
      users,
      [
        { id: 'u_je_001', authUserId: 'au_je_1', tier: 'free', createdAt: NOW, updatedAt: NOW },
        { id: 'u_je_250', authUserId: 'au_je_250', tier: 'premium', createdAt: NOW, updatedAt: NOW },
        { id: 'u_je_499', authUserId: 'au_je_499', tier: 'student', createdAt: NOW, updatedAt: NOW },
      ],
      6,
    );

    const ids500 = Array.from({ length: 500 }, (_, i) => `u_je_${String(i).padStart(3, '0')}`);
    const { results } = await env.DB.prepare(
      'SELECT id FROM users WHERE id IN (SELECT value FROM json_each(?1)) ORDER BY id ASC',
    )
      .bind(JSON.stringify(ids500))
      .all<{ id: string }>();

    expect(results.map((r) => r.id)).toEqual(['u_je_001', 'u_je_250', 'u_je_499']);
  });

  it('8. computes LAST_VALUE with full window frame and id ASC tie-break', async () => {
    const t1 = '2026-12-19T10:00:00.000Z';
    const t2 = '2026-12-19T11:00:00.000Z';
    const essayStmt = env.DB.prepare(
      'INSERT INTO essays (id, user_id, task, type, submitted_at, content, question, word_count) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)',
    );
    const gradeStmt = env.DB.prepare(
      'INSERT INTO grading_results (id, user_id, essay_id, task, overall_band, tr_band, cc_band, lr_band, gr_band, error_summary_json, result_json, graded_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12)',
    );

    await env.DB.batch([
      essayStmt.bind('e_1', 'u_win', 'task2', 'opinion', t1, 'text', 'q', 260),
      essayStmt.bind('e_2', 'u_win', 'task2', 'opinion', t2, 'text', 'q', 270),
      essayStmt.bind('e_3', 'u_win', 'task2', 'opinion', t2, 'text', 'q', 280),
      gradeStmt.bind('g_1', 'u_win', 'e_1', 'task2', 6.0, 6, 6, 6, 6, '{}', '{}', t1),
      gradeStmt.bind('g_2', 'u_win', 'e_2', 'task2', 7.0, 7, 7, 7, 7, '{}', '{}', t2),
      gradeStmt.bind('g_3', 'u_win', 'e_3', 'task2', 7.5, 7.5, 7.5, 7.5, 7.5, '{}', '{}', t2),
    ]);

    const { results } = await env.DB.prepare(
      `SELECT DISTINCT user_id,
         FIRST_VALUE(overall_band) OVER (PARTITION BY user_id ORDER BY graded_at ASC, id ASC) AS first_band,
         LAST_VALUE(overall_band) OVER (
           PARTITION BY user_id ORDER BY graded_at ASC, id ASC
           ROWS BETWEEN UNBOUNDED PRECEDING AND UNBOUNDED FOLLOWING
         ) AS last_band
       FROM grading_results WHERE user_id = ?1`,
    )
      .bind('u_win')
      .all<{ user_id: string; first_band: number; last_band: number }>();

    expect(results).toEqual([{ user_id: 'u_win', first_band: 6, last_band: 7.5 }]);
  });
});
