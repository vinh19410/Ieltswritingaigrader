// Report-only: finds published questions whose sourceUrl matches a freshly
// crawled record but whose contentHash differs (source content changed since
// the question was published). NEVER mutates/archives anything here — the
// pipeline only reports the pair; an admin decides whether to archive.

import type { MongoClient } from 'mongodb';
import type { OrphanCandidate } from './crawl-run-summary';
import type {
  HashedWritingQuestionRecord,
  WritingQuestionImportConfig,
} from '../writing-question-importer/writing-question-import-schema';

interface PublishedWritingQuestionRow {
  sourceUrl: string;
  contentHash: string;
}

export async function findOrphanCandidates(
  client: MongoClient,
  config: WritingQuestionImportConfig,
  hashedRecords: HashedWritingQuestionRecord[],
): Promise<OrphanCandidate[]> {
  const recordsWithSourceUrl = hashedRecords.filter(
    (record): record is HashedWritingQuestionRecord & { sourceUrl: string } =>
      Boolean(record.sourceUrl),
  );

  if (recordsWithSourceUrl.length === 0) {
    return [];
  }

  const collection = client.db(config.dbName).collection(config.collectionName);
  const sourceUrls = [...new Set(recordsWithSourceUrl.map((record) => record.sourceUrl))];

  const publishedDocs = (await collection
    .find(
      { sourceUrl: { $in: sourceUrls }, status: 'published' },
      { projection: { _id: 0, sourceUrl: 1, contentHash: 1 } },
    )
    .toArray()) as unknown as PublishedWritingQuestionRow[];

  const publishedHashBySourceUrl = new Map(
    publishedDocs.map((doc) => [doc.sourceUrl, doc.contentHash]),
  );

  const orphanCandidates: OrphanCandidate[] = [];

  for (const record of recordsWithSourceUrl) {
    const publishedHash = publishedHashBySourceUrl.get(record.sourceUrl);

    if (publishedHash && publishedHash !== record.contentHash) {
      orphanCandidates.push({
        sourceUrl: record.sourceUrl,
        publishedHash,
        newHash: record.contentHash,
      });
    }
  }

  return orphanCandidates;
}

export async function findOrphanCandidatesViaInternalApi(
  client: {
    findOrphanCandidates(
      records: Array<{ sourceUrl: string; contentHash: string }>,
    ): Promise<OrphanCandidate[]>;
  },
  hashedRecords: HashedWritingQuestionRecord[],
): Promise<OrphanCandidate[]> {
  const recordsWithSourceUrl = hashedRecords.filter(
    (record): record is HashedWritingQuestionRecord & { sourceUrl: string } =>
      Boolean(record.sourceUrl),
  );

  if (recordsWithSourceUrl.length === 0) {
    return [];
  }

  return client.findOrphanCandidates(
    recordsWithSourceUrl.map((record) => ({
      sourceUrl: record.sourceUrl,
      contentHash: record.contentHash,
    })),
  );
}
