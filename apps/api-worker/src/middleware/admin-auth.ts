import type { MiddlewareHandler } from 'hono';
import { HTTPException } from 'hono/http-exception';
import type { AdminRole } from '@writebuddy/contracts';
import { parseAdminUserIds, parseContentEditorUserIds } from '@writebuddy/domain';
import type { WorkerEnv } from '../env';
import type { AppEnv } from '../types';

const DEFAULT_ALLOWED_ROLES: readonly AdminRole[] = ['admin'];

/**
 * Resolves the caller's admin role from CSV allowlists.
 * Empty/missing env allowlists fail closed (`null`).
 * `'admin'` wins when a user ID appears in both lists.
 */
export function resolveAdminRole(
  userId: string | null | undefined,
  env: Pick<WorkerEnv, 'ADMIN_USER_IDS' | 'CONTENT_EDITOR_USER_IDS'>,
): AdminRole | null {
  if (!userId) return null;

  const adminIds = parseAdminUserIds(env.ADMIN_USER_IDS);
  if (adminIds.has(userId)) {
    return 'admin';
  }

  const editorIds = parseContentEditorUserIds(env.CONTENT_EDITOR_USER_IDS);
  if (editorIds.has(userId)) {
    return 'content-editor';
  }

  return null;
}

/**
 * Role-based admin authorization middleware.
 * Must run AFTER `createAuthMiddleware` (missing `userId` -> 401).
 * Defaults to `['admin']` when called with no arguments.
 */
export function requireAdminRoles(...roles: AdminRole[]): MiddlewareHandler<AppEnv> {
  const allowedRoles = roles.length > 0 ? roles : DEFAULT_ALLOWED_ROLES;

  return async (c, next) => {
    const userId = c.get('userId');
    if (!userId) {
      throw new HTTPException(401, { message: 'Authentication required' });
    }

    const role = resolveAdminRole(userId, c.env);
    if (!role || !allowedRoles.includes(role)) {
      throw new HTTPException(403, { message: 'Admin access required' });
    }

    c.set('adminRole', role);
    await next();
  };
}
