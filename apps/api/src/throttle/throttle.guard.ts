import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { ThrottleConfigService } from '../throttle-config/throttle-config.service';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { QUOTA_COST_METADATA_KEY } from '../quota/quota-cost.decorator';

@Injectable()
export class ThrottleGuard implements CanActivate {
  private readonly collection;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly throttleConfigService: ThrottleConfigService,
    private readonly reflector: Reflector,
  ) {
    this.collection = this.db.collection('user_daily_quotas');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.userId;
    const quotaCost = this.reflector.get<number>(QUOTA_COST_METADATA_KEY, context.getHandler()) ?? 1;

    const config = await this.throttleConfigService.getConfig();
    if (!config.enabled) {
      (request as any).throttleMode = 'instant';
      return true;
    }

    const dateKey = new Date().toISOString().slice(0, 10);
    const doc = await this.collection.findOne({ userId, date: dateKey });
    const currentCount = (doc?.count as number) ?? 0;

    const maxExistingCount = config.dailySoftCap - quotaCost;

    if (quotaCost < 1 || currentCount > maxExistingCount) {
      const resetAt = new Date(`${dateKey}T00:00:00.000Z`);
      resetAt.setUTCDate(resetAt.getUTCDate() + 1);
      throw new HttpException(
        {
          status: 'rejected',
          code: 'DAILY_LIMIT_REACHED',
          resetAt: resetAt.toISOString(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    let updatedQuota;
    try {
      updatedQuota = await this.collection.findOneAndUpdate(
        { userId, date: dateKey, count: { $lte: maxExistingCount } },
        { $inc: { count: quotaCost }, $setOnInsert: { createdAt: new Date() } },
        { upsert: true, returnDocument: 'after' },
      );
    } catch (err) {
      if (isDuplicateKeyError(err)) {
        updatedQuota = null;
      } else {
        throw err;
      }
    }

    if (!updatedQuota) {
      const resetAt = new Date(`${dateKey}T00:00:00.000Z`);
      resetAt.setUTCDate(resetAt.getUTCDate() + 1);
      throw new HttpException(
        {
          status: 'rejected',
          code: 'DAILY_LIMIT_REACHED',
          resetAt: resetAt.toISOString(),
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    (request as any).throttleMode = 'instant';
    request.quotaReservation = { reserved: true, cost: quotaCost, dateKey };

    return true;
  }
}

function isDuplicateKeyError(err: unknown): boolean {
  return typeof err === 'object' && err !== null && 'code' in err && (err as { code?: number }).code === 11000;
}
