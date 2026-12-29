import { env } from 'cloudflare:test';
import {
  authAccounts,
  authRateLimits,
  authSessions,
  authUsers,
  authVerifications,
  createD1Client,
} from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import type { AuthEmailQueueMessage } from '../src/queues/queue-types';
import { makeMockQueue } from './payment-test-helpers';

export const API = 'http://localhost:9201';
export const WEB = 'http://localhost:9200';
export const PASSWORD = 'correct horse battery';

export interface AuthReply {
  status: number;
  headers: Headers;
  body: Record<string, unknown> | null;
}

/** The real app and the real Better Auth on local D1, with a recording queue. */
export function makeAuthHarness(overrides: Partial<WorkerEnv> = {}) {
  const { sent, queue } = makeMockQueue();
  const testEnv = {
    ...(env as WorkerEnv),
    BETTER_AUTH_SECRET: 'test-only-secret-with-at-least-32-characters',
    BETTER_AUTH_URL: API,
    WEB_APP_ORIGIN: WEB,
    EVENTS_QUEUE: queue,
    ...overrides,
  } as WorkerEnv;
  const app = createApp();
  const apiOrigin = testEnv.BETTER_AUTH_URL ?? API;
  const webOrigin = testEnv.WEB_APP_ORIGIN ?? WEB;

  const request = (path: string, init: RequestInit = {}): Promise<Response> =>
    Promise.resolve(
      app.fetch(new Request(`${apiOrigin}${path}`, { redirect: 'manual', ...init }), testEnv),
    );

  const post = async (
    path: string,
    body: unknown,
    headers: Record<string, string> = {},
  ): Promise<AuthReply> => {
    const res = await request(`/api/auth${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        origin: webOrigin,
        'cf-connecting-ip': '203.0.113.10',
        ...headers,
      },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    return {
      status: res.status,
      headers: res.headers,
      body: res.headers.get('content-type')?.includes('json')
        ? (JSON.parse(text) as Record<string, unknown>)
        : null,
    };
  };

  const signUp = (email: string, extra: Record<string, unknown> = {}) =>
    post('/sign-up/email', { email, password: PASSWORD, name: 'Lan Nguyen', ...extra });

  const settingsStatus = async (token: string | null): Promise<number> => {
    const res = await request('/user-settings', {
      headers: token ? { authorization: `Bearer ${token}` } : {},
    });
    await res.body?.cancel();
    return res.status;
  };

  const emails = () =>
    sent.filter((msg): msg is AuthEmailQueueMessage => msg.type === 'auth.email');

  return { env: testEnv, sent, emails, request, post, signUp, settingsStatus };
}

export function bearerOf(reply: AuthReply): string {
  const token = reply.headers.get('set-auth-token');
  if (!token) throw new Error(`No set-auth-token header (status=${reply.status})`);
  return token;
}

/** `Cookie` header made of every `Set-Cookie` in a response. */
export function cookieHeader(headers: Headers): string {
  return headers
    .getSetCookie()
    .map((cookie) => cookie.split(';')[0])
    .join('; ');
}

/** Follows an emailed reset link the way a browser does and returns the token. */
export async function openResetLink(
  request: (path: string, init?: RequestInit) => Promise<Response>,
  link: string,
): Promise<string> {
  const { pathname, search } = new URL(link);
  const res = await request(`${pathname}${search}`);
  const token = new URL(res.headers.get('location') ?? '').searchParams.get('token');
  if (!token) throw new Error(`Reset link gave no token (status=${res.status})`);
  return token;
}

export async function clearAuthTables(dbBinding: D1Database): Promise<void> {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.delete(authSessions);
  await db.delete(authAccounts);
  await db.delete(authVerifications);
  await db.delete(authRateLimits);
  await db.delete(authUsers);
}
