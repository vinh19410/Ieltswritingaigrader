import { sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  emailLeads,
  emailLeadSources,
  toUtcIso24,
  type WriteBuddyD1Db,
} from '@writebuddy/db-d1';

export const emailLeadRequestSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  source: z.enum(['post_grading', 'quota_blocked', 'landing_page']),
});

export type EmailLeadSource = z.infer<typeof emailLeadRequestSchema>['source'];

export async function upsertEmailLead(
  db: WriteBuddyD1Db,
  email: string,
  source: EmailLeadSource,
  now: Date = new Date(),
): Promise<{ success: true }> {
  const nowUtc = toUtcIso24(now);

  await db.batch([
    db
      .insert(emailLeads)
      .values({
        email,
        primarySource: source,
        submissionCount: 1,
        createdAt: nowUtc,
        updatedAt: nowUtc,
      })
      .onConflictDoUpdate({
        target: emailLeads.email,
        set: {
          submissionCount: sql`${emailLeads.submissionCount} + 1`,
          updatedAt: nowUtc,
        },
      }),
    db
      .insert(emailLeadSources)
      .values({ email, source })
      .onConflictDoNothing({
        target: [emailLeadSources.email, emailLeadSources.source],
      }),
  ]);

  return { success: true };
}
