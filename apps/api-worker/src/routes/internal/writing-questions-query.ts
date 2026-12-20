import { sql } from 'drizzle-orm';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../../types';
import { parseJsonBody } from '../user/request-helpers';

const MAX_LOOKUP_ITEMS = 500;

const lookupHashesRequestSchema = z.object({
  contentHashes: z.array(z.string().trim().min(1)).max(MAX_LOOKUP_ITEMS),
});

const orphanCandidatesRequestSchema = z.object({
  records: z
    .array(
      z.object({
        sourceUrl: z.string().trim().min(1),
        contentHash: z.string().trim().min(1),
      }),
    )
    .max(MAX_LOOKUP_ITEMS),
});

interface HashRow {
  content_hash: string;
}

interface PublishedSourceRow {
  source_url: string;
  content_hash: string;
}

export function createInternalWritingQuestionsQueryRoutes(): Hono<AppEnv> {
  const router = new Hono<AppEnv>();

  router.post('/writing-questions/lookup-hashes', async (c) => {
    const rawBody = await parseJsonBody(c);
    const parsed = lookupHashesRequestSchema.parse(rawBody);
    const uniqueHashes = [...new Set(parsed.contentHashes)];
    c.set('internalItemCount', uniqueHashes.length);

    if (uniqueHashes.length === 0) {
      return c.json({ existingHashes: [] }, 200);
    }

    const db = c.get('db');
    const rows = await db.all<HashRow>(sql`
      SELECT wq.content_hash
      FROM writing_questions wq
      INNER JOIN json_each(${JSON.stringify(uniqueHashes)}) f ON f.value = wq.content_hash
    `);

    return c.json({ existingHashes: rows.map((row) => row.content_hash) }, 200);
  });

  router.post('/writing-questions/orphan-candidates', async (c) => {
    const rawBody = await parseJsonBody(c);
    const parsed = orphanCandidatesRequestSchema.parse(rawBody);
    c.set('internalItemCount', parsed.records.length);

    if (parsed.records.length === 0) {
      return c.json({ orphanCandidates: [] }, 200);
    }

    const sourceUrls = [...new Set(parsed.records.map((rec) => rec.sourceUrl))];
    const db = c.get('db');
    const publishedRows = await db.all<PublishedSourceRow>(sql`
      SELECT wq.source_url, wq.content_hash
      FROM writing_questions wq
      INNER JOIN json_each(${JSON.stringify(sourceUrls)}) f ON f.value = wq.source_url
      WHERE wq.status = 'published'
    `);

    const publishedBySourceUrl = new Map(
      publishedRows.map((row) => [row.source_url, row.content_hash]),
    );

    const orphanCandidates: Array<{
      sourceUrl: string;
      publishedHash: string;
      newHash: string;
    }> = [];
    for (const record of parsed.records) {
      const publishedHash = publishedBySourceUrl.get(record.sourceUrl);
      if (publishedHash && publishedHash !== record.contentHash) {
        orphanCandidates.push({
          sourceUrl: record.sourceUrl,
          publishedHash,
          newHash: record.contentHash,
        });
      }
    }

    return c.json({ orphanCandidates }, 200);
  });

  return router;
}
