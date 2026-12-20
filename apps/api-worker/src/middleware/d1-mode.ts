import type { MiddlewareHandler } from 'hono';
import { createD1Client, type D1ReadMode } from '@writebuddy/db-d1';
import type { AppEnv } from '../types';

/**
 * Binding Ruling #2:
 * - Default to `first-primary` on every route.
 * - Allow `first-unconstrained` ONLY on the 3 public read route groups:
 *   1. GET /writing-questions and GET /writing-questions/*
 *   2. GET /leaderboard
 *   3. POST /vocabulary/lookup
 * - Never read or emit any `x-d1-bookmark` header.
 */
export function resolveD1ReadMode(method: string, path: string): D1ReadMode {
  const upper = method.toUpperCase();
  if (
    upper === 'GET' &&
    (path === '/writing-questions' || path.startsWith('/writing-questions/'))
  ) {
    return 'first-unconstrained';
  }
  if (upper === 'GET' && path === '/leaderboard') {
    return 'first-unconstrained';
  }
  if (upper === 'POST' && path === '/vocabulary/lookup') {
    return 'first-unconstrained';
  }
  return 'first-primary';
}

export const d1ModeMiddleware: MiddlewareHandler<AppEnv> = async (c, next) => {
  const mode = resolveD1ReadMode(c.req.method, c.req.path);
  c.set('d1Mode', mode);
  c.set('db', createD1Client(c.env.DB, mode));
  await next();
};
