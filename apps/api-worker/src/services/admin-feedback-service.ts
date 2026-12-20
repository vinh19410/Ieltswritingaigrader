import { desc, eq, sql } from 'drizzle-orm';
import { HTTPException } from 'hono/http-exception';
import type {
  AdminFeedbackItem,
  AdminFeedbackListResponse,
  FeedbackContext,
  FeedbackStatus,
  FeedbackType,
} from '@writebuddy/contracts';
import { feedback, toUtcIso24, type WriteBuddyD1Db } from '@writebuddy/db-d1';

type FeedbackRow = typeof feedback.$inferSelect;

function parseContextAndContact(raw: string | null): {
  allowContact: boolean;
  context: FeedbackContext;
} {
  if (!raw) {
    return { allowContact: false, context: {} };
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      return { allowContact: false, context: {} };
    }
    const obj = parsed as Record<string, unknown>;
    const allowContact = obj.allowContact === true;
    const { allowContact: _omit, ...rest } = obj;
    return {
      allowContact,
      context: rest as FeedbackContext,
    };
  } catch {
    return { allowContact: false, context: {} };
  }
}

function mapFeedbackRow(row: FeedbackRow): AdminFeedbackItem {
  const { allowContact, context } = parseContextAndContact(row.contextJson);
  const status: FeedbackStatus = row.status === 'processed' ? 'processed' : 'pending';

  return {
    id: row.id,
    userId: row.userId?.trim() || 'anonymous',
    type: row.type as FeedbackType,
    message: row.message,
    allowContact,
    context,
    createdAt: row.createdAt,
    status,
    processedAt: row.processedAt ?? null,
  };
}

export async function listFeedbackForAdmin(
  db: WriteBuddyD1Db,
  page: number,
  limit: number,
  status?: FeedbackStatus,
): Promise<AdminFeedbackListResponse> {
  const safePage = Math.max(page, 1);
  const safeLimit = Math.min(Math.max(limit, 1), 50);
  const offset = (safePage - 1) * safeLimit;

  const whereClause = status ? eq(feedback.status, status) : undefined;

  const listQuery = whereClause
    ? db
        .select()
        .from(feedback)
        .where(whereClause)
        .orderBy(desc(feedback.createdAt), desc(feedback.id))
        .limit(safeLimit)
        .offset(offset)
    : db
        .select()
        .from(feedback)
        .orderBy(desc(feedback.createdAt), desc(feedback.id))
        .limit(safeLimit)
        .offset(offset);

  const countQuery = whereClause
    ? db.select({ total: sql<number>`COUNT(*)` }).from(feedback).where(whereClause)
    : db.select({ total: sql<number>`COUNT(*)` }).from(feedback);

  const [rows, countRows] = await db.batch([listQuery, countQuery]);
  const total = Number(countRows[0]?.total ?? 0);

  return {
    items: rows.map(mapFeedbackRow),
    total,
    page: safePage,
    limit: safeLimit,
    totalPages: total === 0 ? 0 : Math.ceil(total / safeLimit),
  };
}

export async function setFeedbackStatusForAdmin(
  db: WriteBuddyD1Db,
  id: string,
  status: FeedbackStatus,
  now: Date = new Date(),
): Promise<AdminFeedbackItem> {
  const processedAt = status === 'processed' ? toUtcIso24(now) : null;

  const updated = await db
    .update(feedback)
    .set({ status, processedAt })
    .where(eq(feedback.id, id))
    .returning();

  const row = updated[0];
  if (!row) {
    throw new HTTPException(404, { message: 'Feedback not found' });
  }

  return mapFeedbackRow(row);
}
