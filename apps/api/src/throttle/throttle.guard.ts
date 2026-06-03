import {
  CanActivate,
  ExecutionContext,
  Injectable,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { Inject } from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { ThrottleConfigService } from '../throttle-config/throttle-config.service';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';

@Injectable()
export class ThrottleGuard implements CanActivate {
  private readonly collection;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly throttleConfigService: ThrottleConfigService,
  ) {
    this.collection = this.db.collection('user_daily_quotas');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.userId;

    const config = await this.throttleConfigService.getConfig();
    if (!config.enabled) {
      (request as any).throttleMode = 'instant';
      return true;
    }

    const dateKey = new Date().toISOString().slice(0, 10);
    const doc = await this.collection.findOne({ userId, date: dateKey });
    const currentCount = (doc?.count as number) ?? 0;

    if (currentCount >= config.dailySoftCap) {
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

    // Increment count atomically
    await this.collection.findOneAndUpdate(
      { userId, date: dateKey },
      { $inc: { count: 1 }, $setOnInsert: { createdAt: new Date() } },
      { upsert: true, returnDocument: 'after' },
    );

    if (currentCount < config.instantLimit) {
      (request as any).throttleMode = 'instant';
    } else {
      (request as any).throttleMode = 'queued';
      (request as any).throttleConfig = config;
    }

    return true;
  }
}
