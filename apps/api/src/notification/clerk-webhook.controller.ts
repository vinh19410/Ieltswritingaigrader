import { Controller, Inject, Logger, Post, RawBodyRequest, Req, UnauthorizedException } from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import type { Request as ExpressRequest } from 'express';
import { verifyWebhook } from '@clerk/backend/webhooks';
import { clerkUserCreatedSchema, type ClerkUserCreated } from './clerk-user-created.schema';
import { NotificationService } from './notification.service';

/** Verifier seam: resolves a signed Clerk webhook request to `{ type, data }`, or throws. */
export type ClerkWebhookVerifier = (request: Request) => Promise<{ type: string; data: unknown }>;

export const CLERK_WEBHOOK_VERIFIER = Symbol('CLERK_WEBHOOK_VERIFIER');

const NEW_USER_FIELD_MAX_LENGTH = 64;
const NEW_USER_MESSAGE_MAX_LENGTH = 1900;

/**
 * Adapts an Express request (raw-body enabled) to the web-standard Request that
 * `verifyWebhook` from `@clerk/backend/webhooks` requires (`headers.get()` +
 * `await request.text()`). Express headers are a plain object (values may be
 * arrays for repeated headers), so they are folded into a `Headers` instance.
 */
export function toWebRequest(req: RawBodyRequest<ExpressRequest>): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (value === undefined) continue;
    headers.set(key, Array.isArray(value) ? value.join(',') : value);
  }
  return new Request('http://clerk.local/clerk-webhook', {
    method: 'POST',
    headers,
    body: req.rawBody ?? Buffer.alloc(0),
  });
}

/**
 * Collapse newlines/tabs (a hostile profile field must not spoof extra lines),
 * strip backticks (values are rendered inside inline code in the message), and
 * truncate.
 */
export function sanitizeNewUserField(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/`/g, "'")
    .trim()
    .slice(0, NEW_USER_FIELD_MAX_LENGTH);
}

export function buildNewUserMessage(user: ClerkUserCreated): string {
  const primaryEmail =
    user.email_addresses.find((email) => email.id === user.primary_email_address_id)
      ?.email_address ?? user.email_addresses[0]?.email_address;
  const email = sanitizeNewUserField(primaryEmail) || 'khong ro';

  const fullName = sanitizeNewUserField(
    [user.first_name, user.last_name].filter(Boolean).join(' '),
  );
  const name = fullName || sanitizeNewUserField(user.username) || 'khong ro';

  // User-derived values render inside inline code so Discord cannot render
  // markdown (links, formatting) from a hostile profile field.
  const lines = [
    '[NEW USER] WriteBuddy co nguoi dung moi dang ky',
    `Email: \`${email}\``,
    `Name: \`${name}\``,
    `Clerk ID: \`${sanitizeNewUserField(user.id) || 'khong ro'}\``,
    `Created: ${formatClerkTimestamp(user.created_at)}`,
  ];
  return lines.join('\n').slice(0, NEW_USER_MESSAGE_MAX_LENGTH);
}

/**
 * Clerk timestamps are epoch milliseconds. An out-of-range value must not make
 * `toISOString()` throw (that would 500 and trigger endless Svix retries).
 */
export function formatClerkTimestamp(epochMs: number): string {
  const date = new Date(epochMs);
  return Number.isNaN(date.getTime()) ? 'khong ro' : date.toISOString();
}

@Controller('clerk-webhook')
export class ClerkWebhookController {
  private readonly logger = new Logger(ClerkWebhookController.name);

  constructor(
    @Inject(CLERK_WEBHOOK_VERIFIER) private readonly verifier: ClerkWebhookVerifier,
    private readonly notificationService: NotificationService,
  ) {}

  /**
   * Public Clerk webhook endpoint. Fails closed: any verification error
   * (missing/invalid signature, unset secret) maps to 401. Only `user.created`
   * triggers a Discord send; every other path returns 200 so Clerk never
   * retries on handled input.
   */
  @SkipThrottle()
  @Post()
  async handleClerkWebhook(@Req() req: RawBodyRequest<ExpressRequest>): Promise<{ received: boolean }> {
    let event: { type: string; data: unknown };
    try {
      event = await this.verifier(toWebRequest(req));
    } catch (err) {
      this.logger.warn(`Clerk webhook rejected (${(err as Error).name})`);
      throw new UnauthorizedException('Invalid webhook signature');
    }

    if (event.type !== 'user.created') {
      return { received: true };
    }

    const parsed = clerkUserCreatedSchema.safeParse(event.data);
    if (!parsed.success) {
      // Never log the payload or zod error object (they carry PII): id + issue codes only.
      const issues = parsed.error.issues
        .map((issue) => `${issue.path.join('.')}:${issue.code}`)
        .join(', ');
      const dataId =
        typeof event.data === 'object' && event.data !== null && 'id' in event.data
          ? String((event.data as { id?: unknown }).id)
          : 'unknown';
      this.logger.error(`user.created payload failed schema (id=${dataId} issues=${issues})`);
      return { received: true };
    }

    await this.notificationService.sendDiscordMessage(buildNewUserMessage(parsed.data));
    return { received: true };
  }
}

/** Provider factory: wraps `verifyWebhook`, always passing the secret explicitly. */
export function createClerkWebhookVerifier(signingSecret: string): ClerkWebhookVerifier {
  if (!signingSecret) {
    // Fail closed while keeping the app bootable without the secret.
    return async () => {
      throw new Error('CLERK_WEBHOOK_SECRET is not set');
    };
  }
  return async (request: Request) => verifyWebhook(request, { signingSecret });
}
