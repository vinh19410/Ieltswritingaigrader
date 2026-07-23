import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthenticatedRequest } from './authenticated-request.interface';
import { parseAdminUserIds } from './admin-user-ids';

@Injectable()
export class AdminGuard implements CanActivate {
  private readonly adminUserIds: Set<string>;

  constructor(private readonly configService: ConfigService) {
    this.adminUserIds = parseAdminUserIds(
      this.configService.get<string>('ADMIN_USER_IDS'),
    );
  }

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.userId;

    if (!userId || !this.adminUserIds.has(userId)) {
      throw new ForbiddenException('Admin access required');
    }

    return true;
  }
}
