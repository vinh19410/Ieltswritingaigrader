import {
  CanActivate,
  ExecutionContext,
  Injectable,
  Inject,
} from '@nestjs/common';
import { Db } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { QuotaGuard } from '../quota/quota.guard';
import { ThrottleGuard } from './throttle.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';

@Injectable()
export class TierAwareQuotaGuard implements CanActivate {
  private readonly usersCollection;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly quotaGuard: QuotaGuard,
    private readonly throttleGuard: ThrottleGuard,
  ) {
    this.usersCollection = this.db.collection('users');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    // TODO: remove before re-enabling paywall
    if (process.env.PAYWALL_DISABLED === 'true') {
      const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
      (request as any).throttleMode = 'instant';
      return true;
    }

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const userId = request.userId;

    const user = await this.usersCollection.findOne({ clerkId: userId });
    const tier = (user?.tier as string) ?? 'free';

    if (tier === 'premium') {
      return this.throttleGuard.canActivate(context);
    }

    // Free tier — use existing QuotaGuard (hard limit 3/day)
    (request as any).throttleMode = 'instant';
    return this.quotaGuard.canActivate(context);
  }
}
