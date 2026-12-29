import { sql } from 'drizzle-orm';
import type { BatchItem } from 'drizzle-orm/batch';
import { Hono } from 'hono';
import {
  internalBatchUpsertQuestionsRequestSchema,
  internalBatchUpsertQuestionsResponseSchema,
  type InternalWritingQuestionItem,
} from '@writebuddy/contracts';
import {
  computeD1RowsPerInsert,
  toUtcIso24,
  writingQuestionRawPayloads,
  writingQuestions,
} from '@writebuddy/db-d1';
import { generateObjectIdHex } from '../../services/admin-writing-questions-helpers';
import type { AppEnv, WorkerDeps } from '../../types';
import { parseJsonBody } from '../user/request-helpers';

/**
 * A crawl always sends its own copy of the image. Keep the stored one when an admin made it
 * (`manual/`), or when the crawl only has the YouPass original. D1 allows LIKE patterns of at
 * most 50 bytes, so the admin check matches the folder without the host.
 */
const PRESERVE_R2_IMAGE_URL_SQL = sql`
  CASE
    WHEN excluded.source_image_url IS NULL THEN writing_questions.source_image_url
    WHEN writing_questions.source_image_url LIKE '%/writing-questions/manual/%' THEN writing_questions.source_image_url
    WHEN writing_questions.source_image_url IS NOT NULL
      AND lower(writing_questions.source_image_url) NOT LIKE 'https://cms.youpass.vn/%'
      AND lower(writing_questions.source_image_url) NOT LIKE 'http://cms.youpass.vn/%'
      AND (
        lower(excluded.source_image_url) LIKE 'https://cms.youpass.vn/%'
        OR lower(excluded.source_image_url) LIKE 'http://cms.youpass.vn/%'
      )
      THEN writing_questions.source_image_url
    ELSE excluded.source_image_url
  END
`;

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) chunks.push(items.slice(i, i + size));
  return chunks;
}

export function createInternalWritingQuestionsBatchRoutes(deps?: WorkerDeps): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/writing-questions/batch-upsert', async (c) => {
    const parsed = internalBatchUpsertQuestionsRequestSchema.parse(await parseJsonBody(c));
    const db = c.get('db');
    const nowIso = toUtcIso24(deps?.now ? deps.now() : new Date());

    const deduped = new Map<string, InternalWritingQuestionItem>();
    for (const item of parsed.items) deduped.set(item.contentHash, item);
    const items = [...deduped.values()];
    c.set('internalItemCount', items.length);

    const candidateIdByHash = new Map<string, string>();
    const rows = items.map((item) => {
      const id = generateObjectIdHex();
      candidateIdByHash.set(item.contentHash, id);
      return {
        id,
        contentHash: item.contentHash,
        task: item.task,
        type: item.type,
        status: item.status ?? 'draft',
        title: item.title,
        promptText: item.promptText,
        sourceUrl: item.sourceUrl ?? null,
        sourceImageUrl: item.sourceImageUrl ?? null,
        tagsJson: JSON.stringify(item.tags ?? []),
        visualInventoryJson: item.visualInventory != null ? JSON.stringify(item.visualInventory) : null,
        metaJson: item.meta != null ? JSON.stringify(item.meta) : null,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
    });

    const upsertStmts: BatchItem<'sqlite'>[] = chunkArray(rows, computeD1RowsPerInsert(14)).map(
      (chunk) =>
      db
        .insert(writingQuestions)
        .values(chunk)
        .onConflictDoUpdate({
          target: writingQuestions.contentHash,
          set: {
            task: sql`excluded.task`,
            type: sql`excluded.type`,
            title: sql`excluded.title`,
            promptText: sql`excluded.prompt_text`,
            sourceUrl: sql`COALESCE(excluded.source_url, writing_questions.source_url)`,
            sourceImageUrl: PRESERVE_R2_IMAGE_URL_SQL,
            tagsJson: sql`excluded.tags_json`,
            visualInventoryJson: sql`COALESCE(excluded.visual_inventory_json, writing_questions.visual_inventory_json)`,
            metaJson: sql`COALESCE(excluded.meta_json, writing_questions.meta_json)`,
            updatedAt: sql`excluded.updated_at`,
          },
        })
        .returning({ id: writingQuestions.id, contentHash: writingQuestions.contentHash }),
    );

    const batchResults = (await db.batch(
      upsertStmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]],
    )) as Array<Array<{ id: string; contentHash: string }>>;

    const returnedIdByHash = new Map<string, string>();
    let inserted = 0;
    let updated = 0;
    for (const chunkRows of batchResults) {
      for (const row of chunkRows) {
        returnedIdByHash.set(row.contentHash, row.id);
        const wasInserted = row.id === candidateIdByHash.get(row.contentHash);
        if (wasInserted) {
          inserted += 1;
        } else {
          updated += 1;
        }
      }
    }

    const rawRows = items
      .filter((item) => item.rawPayload != null)
      .map((item) => ({
        questionId: returnedIdByHash.get(item.contentHash)!,
        rawPayloadJson: JSON.stringify(item.rawPayload),
        rawPayloadR2Key: null,
        updatedAt: nowIso,
      }));

    if (rawRows.length > 0) {
      const rawStmts: BatchItem<'sqlite'>[] = chunkArray(rawRows, computeD1RowsPerInsert(4)).map(
        (chunk) =>
        db
          .insert(writingQuestionRawPayloads)
          .values(chunk)
          .onConflictDoUpdate({
            target: writingQuestionRawPayloads.questionId,
            set: {
              rawPayloadJson: sql`excluded.raw_payload_json`,
              rawPayloadR2Key: sql`COALESCE(excluded.raw_payload_r2_key, writing_question_raw_payloads.raw_payload_r2_key)`,
              updatedAt: sql`excluded.updated_at`,
            },
          }),
      );
      await db.batch(rawStmts as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]);
    }

    const ids = items.map((item) => returnedIdByHash.get(item.contentHash)!);
    return c.json(internalBatchUpsertQuestionsResponseSchema.parse({ inserted, updated, ids }), 200);
  });

  return router;
}
