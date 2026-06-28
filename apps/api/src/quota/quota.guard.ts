import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { QuotaService } from './quota.service';
import { QUOTA_COST_METADATA_KEY } from './quota-cost.decorator';

@Injectable()
export class QuotaGuard implements CanActivate {
  constructor(
    private readonly quotaService: QuotaService,
    private readonly reflector: Reflector,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const response = context.switchToHttp().getResponse();
    const userId = request.userId;
    const quotaCost = this.reflector.get<number>(QUOTA_COST_METADATA_KEY, context.getHandler()) ?? 1;

    const result = await this.quotaService.reserveSlots(userId, quotaCost);

    response.setHeader('X-RateLimit-Remaining', String(result.remaining));
    response.setHeader('X-RateLimit-Reset', result.resetAt.toISOString());

    if (!result.allowed) {
      throw new HttpException(
        {
          ok: false,
          code: 'QUOTA_EXCEEDED',
          remaining: 0,
          resetAt: result.resetAt.toISOString(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    request.quotaReservation = { reserved: true, cost: quotaCost, dateKey: result.dateKey };

    return true;
  }
}
