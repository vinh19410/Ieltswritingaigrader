import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AppEnv } from '../../types';

export function requireUserId(c: Context<AppEnv>): string {
  const userId = c.get('userId');
  if (!userId) {
    throw new HTTPException(401, { message: 'Authentication required' });
  }
  return userId;
}

export async function parseJsonBody(c: Context<AppEnv>): Promise<unknown> {
  try {
    return await c.req.json();
  } catch {
    throw new HTTPException(400, { message: 'Invalid JSON request body' });
  }
}

export function parseIntQueryParam(raw: string | undefined, defaultValue: number): number {
  if (raw === undefined || raw.trim().length === 0) return defaultValue;
  const parsed = Number(raw.trim());
  if (!Number.isInteger(parsed)) {
    throw new HTTPException(400, { message: 'Invalid integer query parameter' });
  }
  return parsed;
}
