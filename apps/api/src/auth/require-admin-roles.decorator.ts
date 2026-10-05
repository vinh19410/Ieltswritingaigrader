import { SetMetadata } from '@nestjs/common';
import type { AdminRole } from '@writebuddy/contracts';

/**
 * Metadata key read by AdminGuard via Reflector. Declared once here — both the
 * decorator and the guard must import this constant instead of repeating the
 * string, otherwise handler/class metadata silently stops matching the guard.
 */
export const ADMIN_ROLES_METADATA = 'adminRequiredRoles';

/**
 * Restrict an admin route to a subset of admin roles (e.g. allow content
 * editors onto the questions controller). An empty call falls back to the
 * guard default ['admin'] instead of producing an unreachable route.
 */
export const RequireAdminRoles = (...roles: AdminRole[]) =>
  SetMetadata(
    ADMIN_ROLES_METADATA,
    roles.length > 0 ? roles : (['admin'] as AdminRole[]),
  );
