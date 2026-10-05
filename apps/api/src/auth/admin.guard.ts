import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import type { AdminRole } from '@writebuddy/contracts';
import type { AuthenticatedRequest } from './authenticated-request.interface';
import {
  parseAdminUserIds,
  parseContentEditorUserIds,
} from './admin-user-ids';
import { ADMIN_ROLES_METADATA } from './require-admin-roles.decorator';

const DEFAULT_ALLOWED_ROLES: AdminRole[] = ['admin'];

@Injectable()
export class AdminGuard implements CanActivate {
  private readonly adminUserIds: Set<string>;
  private readonly contentEditorUserIds: Set<string>;

  constructor(
    private readonly configService: ConfigService,
    private readonly reflector: Reflector,
  ) {
    this.adminUserIds = parseAdminUserIds(
      this.configService.get<string>('ADMIN_USER_IDS'),
    );
    this.contentEditorUserIds = parseContentEditorUserIds(
      this.configService.get<string>('CONTENT_EDITOR_USER_IDS'),
    );
  }

  /**
   * Admin wins when a user id appears in both allowlists (admin is a
   * superset of the content-editor role).
   */
  resolveAdminRole(userId?: string): AdminRole | null {
    if (!userId) {
      return null;
    }
    if (this.adminUserIds.has(userId)) {
      return 'admin';
    }
    if (this.contentEditorUserIds.has(userId)) {
      return 'content-editor';
    }
    return null;
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const role = this.resolveAdminRole(request.userId);

    if (!role) {
      throw new ForbiddenException('Admin access required');
    }

    const allowedRoles =
      this.reflector.getAllAndOverride<AdminRole[] | undefined>(
        ADMIN_ROLES_METADATA,
        [context.getHandler(), context.getClass()],
      ) ?? DEFAULT_ALLOWED_ROLES;

    if (!allowedRoles.includes(role)) {
      throw new ForbiddenException('Admin access required');
    }

    request.adminRole = role;
    return true;
  }
}
