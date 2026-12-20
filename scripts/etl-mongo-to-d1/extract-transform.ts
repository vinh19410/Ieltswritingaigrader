import { createHash } from 'node:crypto';
import { collectQuestionSurfaces } from './surface-extractor.ts';
import type {
  D1QuestionRawPayloadRow,
  D1QuestionSurfaceRow,
  D1WritingQuestionRow,
  MongoQuestionDoc,
  QuestionStatus,
  QuestionTask,
  QuestionsEtlDataset,
} from './types.ts';
import {
  extractObjectIdHex,
  normalizeCleanText,
  sanitizeJsonValue,
  toUtcIso24Strict,
} from './utf8-nfc-escape.ts';

export { readQuestionsFromFile, readQuestionsFromMongo } from './source-readers.ts';

const ALLOWED_TASKS = new Set<QuestionTask>(['task1', 'task2']);
const ALLOWED_STATUSES = new Set<QuestionStatus>(['draft', 'published', 'archived']);
const DATA_URI_RE = /^\s*data:/i;

function compareBinary(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function optStr(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const clean = normalizeCleanText(value).trim();
  return clean.length > 0 ? clean : undefined;
}

function normalizeHashText(value: string | undefined): string {
  return value?.replace(/\s+/g, ' ').trim() ?? '';
}

export function computeParityContentHash(input: {
  task: QuestionTask;
  type: string;
  title: string;
  prompt: string;
  imageUrl?: string;
  sourceImageUrl?: string;
  sourceUrl?: string;
}): string {
  const hashInput = {
    imageUrl: normalizeHashText(input.sourceImageUrl ?? input.imageUrl),
    prompt: normalizeHashText(input.prompt),
    sourceUrl: normalizeHashText(input.sourceUrl),
    task: input.task,
    title: normalizeHashText(input.title),
    type: normalizeHashText(input.type),
  };
  return createHash('sha256').update(JSON.stringify(hashInput)).digest('hex');
}

function buildQuestionMeta(doc: MongoQuestionDoc, imageUrl?: string, srcImgUrl?: string): string | null {
  const meta: Record<string, unknown> = {};
  const difficulty = optStr(doc.difficulty);
  const sampleAnswer = optStr(doc.sampleAnswer);
  const sourceName = optStr(doc.sourceName);
  if (difficulty !== undefined) meta.difficulty = difficulty;
  if (sampleAnswer !== undefined) meta.sampleAnswer = sampleAnswer;
  if (sourceName !== undefined) meta.sourceName = sourceName;
  if (srcImgUrl !== undefined) meta.sourceImageUrl = srcImgUrl;
  if (imageUrl !== undefined) meta.imageUrl = imageUrl;
  if (doc.importedAt != null) meta.importedAt = sanitizeJsonValue(doc.importedAt);
  return Object.keys(meta).length > 0 ? JSON.stringify(meta) : null;
}

export function transformQuestionsDataset(
  docs: MongoQuestionDoc[],
  options?: { seedIso?: string },
): QuestionsEtlDataset {
  const seedIso = toUtcIso24Strict(options?.seedIso ?? new Date());
  const questions: D1WritingQuestionRow[] = [];
  const surfaceMap = new Map<string, D1QuestionSurfaceRow>();
  const rawPayloads: D1QuestionRawPayloadRow[] = [];
  const seenIds = new Set<string>();
  const seenHashes = new Set<string>();

  for (const doc of docs) {
    const id = extractObjectIdHex(doc._id ?? doc.id);
    if (seenIds.has(id)) throw new Error(`Duplicate question id: ${id}`);
    seenIds.add(id);

    const task = optStr(doc.task) as QuestionTask | undefined;
    if (!task || !ALLOWED_TASKS.has(task)) throw new Error(`Invalid task for ${id}: ${String(doc.task)}`);
    const status = (optStr(doc.status) ?? 'draft') as QuestionStatus;
    if (!ALLOWED_STATUSES.has(status)) throw new Error(`Invalid status for ${id}: ${String(doc.status)}`);
    if (typeof doc.title !== 'string') throw new Error(`Missing title for ${id}`);
    if (typeof doc.prompt !== 'string') throw new Error(`Missing prompt for ${id}`);

    const title = normalizeCleanText(doc.title);
    const promptText = normalizeCleanText(doc.prompt);
    const type = typeof doc.type === 'string' ? normalizeCleanText(doc.type) : '';
    const sourceUrl = optStr(doc.sourceUrl) ?? null;
    const imageUrl = optStr(doc.imageUrl);
    const docSourceImageUrl = optStr(doc.sourceImageUrl);
    if (imageUrl && DATA_URI_RE.test(imageUrl)) {
      throw new Error(`data: URI is forbidden on imageUrl for ${id}`);
    }
    if (docSourceImageUrl && DATA_URI_RE.test(docSourceImageUrl)) {
      throw new Error(`data: URI is forbidden on sourceImageUrl for ${id}`);
    }
    const sourceImageUrl = imageUrl ?? docSourceImageUrl ?? null;

    const contentHash =
      optStr(doc.contentHash) ??
      computeParityContentHash({
        task, type, title, prompt: promptText, imageUrl,
        sourceImageUrl: docSourceImageUrl, sourceUrl: sourceUrl ?? undefined,
      });
    if (seenHashes.has(contentHash)) throw new Error(`Duplicate content_hash ${contentHash} for ${id}`);
    seenHashes.add(contentHash);

    const tags = Array.isArray(doc.tags)
      ? doc.tags.filter((t): t is string => typeof t === 'string').map((t) => normalizeCleanText(t))
      : [];
    const createdAt = toUtcIso24Strict(doc.createdAt ?? doc.updatedAt, seedIso);
    const updatedAt = toUtcIso24Strict(doc.updatedAt ?? doc.createdAt, createdAt);
    const row: D1WritingQuestionRow = {
      id, contentHash, task, type, status, title, promptText, sourceUrl, sourceImageUrl,
      tagsJson: JSON.stringify(tags),
      visualInventoryJson: doc.visualInventory != null ? JSON.stringify(sanitizeJsonValue(doc.visualInventory)) : null,
      metaJson: buildQuestionMeta(doc, imageUrl, docSourceImageUrl),
      createdAt, updatedAt,
    };
    questions.push(row);
    collectQuestionSurfaces(doc, row, surfaceMap);
    if (doc.rawPayload != null) {
      rawPayloads.push({
        questionId: id,
        rawPayloadJson: JSON.stringify(sanitizeJsonValue(doc.rawPayload)),
        rawPayloadR2Key: null,
        updatedAt,
      });
    }
  }

  questions.sort((a, b) => compareBinary(a.id, b.id));
  const surfaces = [...surfaceMap.values()].sort(
    (a, b) =>
      compareBinary(a.questionId, b.questionId) ||
      compareBinary(a.surfaceType, b.surfaceType) ||
      compareBinary(a.version, b.version),
  );
  rawPayloads.sort((a, b) => compareBinary(a.questionId, b.questionId));
  return {
    throttleConfigs: [{ plan: 'premium', dailySoftCap: 20, enabled: 1, updatedAt: seedIso }],
    questions,
    surfaces,
    rawPayloads,
  };
}
