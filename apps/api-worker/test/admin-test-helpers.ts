import {
  aiUsageLogs,
  authUsers,
  crawlRuns,
  createD1Client,
  essays,
  feedback,
  gradingResults,
  subscriptions,
  users,
  writingQuestions,
  writingQuestionSurfaces,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';

export const ADMIN_TOKEN = 'tok_admin';
export const EDITOR_TOKEN = 'tok_editor';
export const BOTH_TOKEN = 'tok_both';
export const REGULAR_TOKEN = 'tok_user';

export const ADMIN_ENV_OVERRIDES = {
  ADMIN_USER_IDS: 'u_admin, u_both',
  CONTENT_EDITOR_USER_IDS: 'u_editor, u_both',
  R2_PUBLIC_URL: 'https://r2.writebuddy.io.vn',
};

export function verifyTestAdminToken(token: string) {
  if (token === ADMIN_TOKEN) return Promise.resolve({ sub: 'u_admin' });
  if (token === EDITOR_TOKEN) return Promise.resolve({ sub: 'u_editor' });
  if (token === BOTH_TOKEN) return Promise.resolve({ sub: 'u_both' });
  if (token === REGULAR_TOKEN) return Promise.resolve({ sub: 'u_regular' });
  return Promise.resolve(null);
}

export function withAdminEnv(baseEnv: WorkerEnv, extra?: Partial<WorkerEnv>): WorkerEnv {
  return {
    ...baseEnv,
    ...ADMIN_ENV_OVERRIDES,
    ...extra,
  } as WorkerEnv;
}

export async function clearAdminTables(dbBinding: D1Database): Promise<void> {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.delete(writingQuestionSurfaces);
  await db.delete(gradingResults);
  await db.delete(essays);
  await db.delete(writingQuestions);
  await db.delete(crawlRuns);
  await db.delete(feedback);
  await db.delete(aiUsageLogs);
  await db.delete(subscriptions);
  await db.delete(users);
  await db.delete(authUsers);
}

export interface AuthUserSeed {
  id: string;
  name: string;
  email: string;
  image: string | null;
  createdAt: string;
}

export function makeAuthUser(id: string, index = 0): AuthUserSeed {
  return {
    id,
    name: `First${index} Last${index}`,
    email: `${id}@example.com`,
    image: `https://img.example.com/${id}.png`,
    createdAt: new Date(Date.UTC(2026, 11, 1, 0, index)).toISOString(),
  };
}

/** Inserts any number of rows with one bound parameter. */
export async function seedAuthUsers(dbBinding: D1Database, rows: AuthUserSeed[]): Promise<void> {
  await dbBinding
    .prepare(
      `INSERT INTO auth_users (id, name, email, email_verified, image, created_at, updated_at)
       SELECT value ->> 'id', value ->> 'name', value ->> 'email', 1, value ->> 'image',
              value ->> 'createdAt', value ->> 'createdAt'
       FROM json_each(?1)`,
    )
    .bind(JSON.stringify(rows))
    .run();
}

/** Minimal valid 1x1 PNG bytes (with genuine PNG magic header). */
export function makePngBytes(extraPayloadBytes = 0): Uint8Array<ArrayBuffer> {
  const header = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d];
  const bytes = new Uint8Array(new ArrayBuffer(header.length + extraPayloadBytes));
  bytes.set(header, 0);
  for (let i = header.length; i < bytes.byteLength; i += 1) {
    bytes[i] = (i * 31) & 0xff;
  }
  return bytes;
}

export function spyD1SqlQueries(baseEnv: WorkerEnv) {
  const queries: string[] = [];
  const wrap = (target: D1Database): D1Database =>
    new Proxy(target, {
      get(obj, prop, receiver) {
        if (prop === 'withSession') {
          const orig = obj.withSession?.bind(obj);
          return (mode?: string) => wrap((orig ? orig(mode) : obj) as unknown as D1Database);
        }
        if (prop === 'prepare') {
          return (sql: string) => {
            queries.push(sql);
            return obj.prepare(sql);
          };
        }
        if (prop === 'exec') {
          return (sql: string) => {
            queries.push(sql);
            return obj.exec(sql);
          };
        }
        const val = Reflect.get(obj, prop, receiver);
        return typeof val === 'function' ? val.bind(obj) : val;
      },
    });
  return { queries, env: { ...baseEnv, DB: wrap(baseEnv.DB) } as WorkerEnv };
}
