import { GUIDE_SCHEMA_VERSION } from '../../packages/contracts/src/writing-question-contracts.ts';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../../packages/domain/src/ielts-writing-framework/ielts-writing-framework.ts';
import { createSampleSourceHash } from '../../packages/domain/src/ielts-writing-framework/sample-source-identity.ts';
import type { D1QuestionSurfaceRow, D1WritingQuestionRow, MongoQuestionDoc } from './types.ts';
import { unwrapJsonValue } from './utf8-nfc-escape.ts';

/** Must equal COLLOCATION_PROMPT_VERSION in the API worker (asserted by the parity test). */
export const WORKER_COLLOCATIONS_VERSION = '2026-08-15-v1';
export const WORKER_GUIDE_VERSION = GUIDE_SCHEMA_VERSION;
export const WORKER_SAMPLE_VERSION = IELTS_WRITING_FRAMEWORK_VERSION;

function rawText(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function parsePayload(surface: D1QuestionSurfaceRow | undefined): unknown {
  return surface ? JSON.parse(surface.payloadJson) : undefined;
}

/**
 * Hash as the Mongo API stamped it: the whole cached guide/collocation objects
 * (including generatedAt, version, visualContentHash) and untouched source text.
 */
export function computeLegacySampleSourceHash(doc: MongoQuestionDoc, row: D1WritingQuestionRow): string {
  return createSampleSourceHash({
    task: row.task,
    type: rawText(doc.type) ?? '',
    prompt: rawText(doc.prompt) ?? '',
    imageUrl: rawText(doc.imageUrl),
    writingGuide: unwrapJsonValue(doc.writingGuide),
    collocationSuggestions: unwrapJsonValue(doc.collocationSuggestions),
    visualInventory: unwrapJsonValue(doc.visualInventory),
  });
}

/** Hash as the API worker computes it: from the emitted D1 rows, whose payloads hold only sections/groups. */
export function computeWorkerSampleSourceHash(
  row: D1WritingQuestionRow,
  guide: D1QuestionSurfaceRow | undefined,
  collocations: D1QuestionSurfaceRow | undefined,
): string {
  return createSampleSourceHash({
    task: row.task,
    type: row.type,
    prompt: row.promptText,
    imageUrl: row.sourceImageUrl ?? undefined,
    writingGuide: parsePayload(guide),
    collocationSuggestions: parsePayload(collocations),
    visualInventory: row.visualInventoryJson ? JSON.parse(row.visualInventoryJson) : undefined,
  });
}
