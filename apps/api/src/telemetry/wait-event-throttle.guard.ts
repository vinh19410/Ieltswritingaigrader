import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import {
  InjectThrottlerStorage,
  ThrottlerException,
  type ThrottlerStorage,
} from '@nestjs/throttler';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';

export const WAIT_EVENT_THROTTLE_LIMIT = 30;
export const WAIT_EVENT_THROTTLE_TTL_MS = 60_000;
const WAIT_EVENT_THROTTLER_NAME = 'wait-events';

/** Rate-limit wait telemetry writes per authenticated user. */
@Injectable()
export class WaitEventThrottleGuard implements CanActivate {
  constructor(
    @InjectThrottlerStorage() private readonly storage: ThrottlerStorage,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const response = http.getResponse<Response>();
    const userId = request.userId;

    if (!userId) {
      throw new UnauthorizedException('Authenticated user is required for wait telemetry');
    }

    const key = `wait-event:${userId}`;
    const result = await this.storage.increment(
      key,
      WAIT_EVENT_THROTTLE_TTL_MS,
      WAIT_EVENT_THROTTLE_LIMIT,
      WAIT_EVENT_THROTTLE_TTL_MS,
      WAIT_EVENT_THROTTLER_NAME,
    );

    response.setHeader('X-RateLimit-Limit', WAIT_EVENT_THROTTLE_LIMIT);
    response.setHeader(
      'X-RateLimit-Remaining',
      Math.max(0, WAIT_EVENT_THROTTLE_LIMIT - result.totalHits),
    );
    response.setHeader('X-RateLimit-Reset', result.timeToExpire);

    if (result.isBlocked) {
      response.setHeader('Retry-After', result.timeToBlockExpire);
      throw new ThrottlerException();
    }

    return true;
  }
}
