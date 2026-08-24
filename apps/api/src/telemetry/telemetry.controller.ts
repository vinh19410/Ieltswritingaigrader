import {
  BadRequestException,
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  PayloadTooLargeException,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import { AuthGuard } from '../auth/auth.guard';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { UserId } from '../auth/user-id.decorator';
import { TelemetryService } from './telemetry.service';
import { WAIT_EVENT_MAX_BODY_BYTES, waitEventSchema } from './wait-event.schema';
import { WaitEventThrottleGuard } from './wait-event-throttle.guard';

@Controller('telemetry')
@UseGuards(AuthGuard)
export class TelemetryController {
  constructor(private readonly telemetryService: TelemetryService) {}

  @Post('wait-event')
  @HttpCode(HttpStatus.NO_CONTENT)
  @SkipThrottle()
  @UseGuards(WaitEventThrottleGuard)
  async recordWaitEvent(
    @Body() body: unknown,
    @UserId() userId: string,
    @Req() request: AuthenticatedRequest,
  ): Promise<void> {
    if (payloadLength(request, body) > WAIT_EVENT_MAX_BODY_BYTES) {
      throw new PayloadTooLargeException({
        ok: false,
        message: 'Wait event payload must be 2KB or smaller',
      });
    }

    const parsed = waitEventSchema.safeParse(stripClientUserId(parseWaitEventBody(body)));
    if (!parsed.success) {
      throw new BadRequestException({
        ok: false,
        message: 'Invalid wait event',
        issues: parsed.error.flatten(),
      });
    }

    await this.telemetryService.recordWaitEvent({
      ...parsed.data,
      userId,
      createdAt: new Date(),
    });
  }
}

function parseWaitEventBody(body: unknown): unknown {
  if (typeof body !== 'string') return body;
  try {
    return JSON.parse(body);
  } catch {
    return body;
  }
}

function stripClientUserId(body: unknown): unknown {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return body;
  if (!('userId' in body)) return body;
  const { userId: _ignored, ...rest } = body as Record<string, unknown>;
  return rest;
}

function payloadLength(request: AuthenticatedRequest, body: unknown): number {
  const raw = request.headers?.['content-length'];
  const headerValue = Array.isArray(raw) ? raw[0] : raw;
  const contentLength = headerValue === undefined ? Number.NaN : Number(headerValue);
  if (Number.isFinite(contentLength) && contentLength > 0) return contentLength;
  return typeof body === 'string' ? body.length : JSON.stringify(body ?? '').length;
}
