import { verifyWebhook } from '@clerk/backend/webhooks';
import { Hono } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { leaderboardUserIdentities, toUtcIso24, users } from '@writebuddy/db-d1';
import { clerkUserCreatedSchema, type ClerkUserCreated } from '@writebuddy/domain/shared';
import type { WorkerEnv } from '../../env';
import type { AppEnv, WorkerDeps } from '../../types';

const NEW_USER_FIELD_MAX_LENGTH = 64;
const NEW_USER_MESSAGE_MAX_LENGTH = 1900;

export function sanitizeNewUserField(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/`/g, "'")
    .trim()
    .slice(0, NEW_USER_FIELD_MAX_LENGTH);
}

export function formatClerkTimestamp(epochMs: number): string {
  const date = new Date(epochMs);
  return Number.isNaN(date.getTime()) ? 'khong ro' : date.toISOString();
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

  const lines = [
    '[NEW USER] WriteBuddy co nguoi dung moi dang ky',
    `Email: \`${email}\``,
    `Name: \`${name}\``,
    `Clerk ID: \`${sanitizeNewUserField(user.id) || 'khong ro'}\``,
    `Created: ${formatClerkTimestamp(user.created_at)}`,
  ];
  return lines.join('\n').slice(0, NEW_USER_MESSAGE_MAX_LENGTH);
}

async function verifyClerkWebhookDefault(
  request: Request,
  env: WorkerEnv,
): Promise<{ type: string; data: unknown }> {
  const signingSecret = env.CLERK_WEBHOOK_SECRET?.trim() ?? '';
  if (signingSecret.length === 0) {
    throw new Error('CLERK_WEBHOOK_SECRET is not set');
  }
  return verifyWebhook(request, { signingSecret });
}

export function createClerkWebhookRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();
  const getNow = () => (deps?.now ? deps.now() : new Date());
  const verifier = deps?.verifyClerkWebhook ?? verifyClerkWebhookDefault;

  router.post('/clerk-webhook', async (c) => {
    let event: { type: string; data: unknown };
    try {
      // Pass untouched `c.req.raw` so Svix HMAC verification runs on exact raw bytes.
      event = await verifier(c.req.raw, c.env);
    } catch (err) {
      const name = err instanceof Error ? err.name : 'Error';
      console.warn(`[clerk-webhook] Signature rejected (${name})`);
      throw new HTTPException(401, { message: 'Invalid webhook signature' });
    }

    if (event.type !== 'user.created') {
      return c.json({ received: true }, 200);
    }

    const parsed = clerkUserCreatedSchema.safeParse(event.data);
    if (!parsed.success) {
      const issues = parsed.error.issues
        .map((issue) => `${issue.path.join('.')}:${issue.code}`)
        .join(', ');
      const dataId =
        typeof event.data === 'object' && event.data !== null && 'id' in event.data
          ? String((event.data as { id?: unknown }).id)
          : 'unknown';
      console.error(`[clerk-webhook] user.created schema failed (id=${dataId} issues=${issues})`);
      return c.json({ received: true }, 200);
    }

    const user = parsed.data;
    const nowIso = toUtcIso24(getNow());
    const fullName = [user.first_name, user.last_name].filter(Boolean).join(' ').trim();
    const displayName = fullName || user.username?.trim() || null;
    const rawImage =
      typeof event.data === 'object' && event.data !== null && 'image_url' in event.data
        ? (event.data as { image_url?: unknown }).image_url
        : null;
    const avatarUrl = typeof rawImage === 'string' && rawImage.length > 0 ? rawImage : null;

    const db = c.get('db');
    await db.batch([
      db
        .insert(users)
        .values({
          id: crypto.randomUUID(),
          clerkId: user.id,
          tier: 'free',
          createdAt: nowIso,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: users.clerkId,
          set: { updatedAt: nowIso },
        }),
      db
        .insert(leaderboardUserIdentities)
        .values({
          userId: user.id,
          displayName,
          avatarUrl,
          updatedAt: nowIso,
        })
        .onConflictDoUpdate({
          target: leaderboardUserIdentities.userId,
          set: { displayName, avatarUrl, updatedAt: nowIso },
        }),
    ]);

    if (c.env.EVENTS_QUEUE) {
      try {
        await c.env.EVENTS_QUEUE.send({
          type: 'discord.welcome',
          content: buildNewUserMessage(user),
        });
      } catch (err) {
        console.warn(
          '[clerk-webhook] Failed to enqueue discord.welcome:',
          err instanceof Error ? err.message : String(err),
        );
      }
    }

    return c.json({ received: true }, 200);
  });

  return router;
}
