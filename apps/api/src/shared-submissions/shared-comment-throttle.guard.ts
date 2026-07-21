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

export const SHARED_COMMENT_THROTTLE_LIMIT = 10;
export const SHARED_COMMENT_THROTTLE_TTL_MS = 60_000;
const SHARED_COMMENT_THROTTLER_NAME = 'shared-comments';

/** Rate-limit all comment writes together for each authenticated user. */
@Injectable()
export class SharedCommentThrottleGuard implements CanActivate {
  constructor(
    @InjectThrottlerStorage() private readonly storage: ThrottlerStorage,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const response = http.getResponse<Response>();
    const userId = request.userId;

    if (!userId) {
      throw new UnauthorizedException('Authenticated user is required for comment writes');
    }

    const key = `shared-comment-writes:${userId}`;
    const result = await this.storage.increment(
      key,
      SHARED_COMMENT_THROTTLE_TTL_MS,
      SHARED_COMMENT_THROTTLE_LIMIT,
      SHARED_COMMENT_THROTTLE_TTL_MS,
      SHARED_COMMENT_THROTTLER_NAME,
    );

    response.setHeader('X-RateLimit-Limit', SHARED_COMMENT_THROTTLE_LIMIT);
    response.setHeader(
      'X-RateLimit-Remaining',
      Math.max(0, SHARED_COMMENT_THROTTLE_LIMIT - result.totalHits),
    );
    response.setHeader('X-RateLimit-Reset', result.timeToExpire);

    if (result.isBlocked) {
      response.setHeader('Retry-After', result.timeToBlockExpire);
      throw new ThrottlerException();
    }

    return true;
  }
}
