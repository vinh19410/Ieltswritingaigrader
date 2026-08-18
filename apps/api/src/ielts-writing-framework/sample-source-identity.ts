import { createHash } from 'node:crypto';
import { normalizeWritingQuestionType, type IeltsWritingTask } from './ielts-writing-framework';

export interface SampleSourceIdentityInput {
  task: IeltsWritingTask;
  type: string;
  prompt: string;
  imageUrl?: string;
  title?: string;
  sourceUrl?: string;
  updatedAt?: Date;
  /** Cached teacher guide the sample essay is anchored to (model-generated data, hashed for invalidation). */
  writingGuide?: unknown;
  /** Cached collocation set the sample essay must draw vocabulary from. */
  collocationSuggestions?: unknown;
  /** Task 1 visual inventory the sample essay is grounded on. Omitted from Task 2 hashes. */
  visualInventory?: unknown;
}

function normalizeText(value: string | undefined): string {
  return value?.trim().replaceAll(/\s+/g, ' ') ?? '';
}

/**
 * Digest a cached teaching surface the essay depends on. Absence must produce a
 * different digest than presence so an essay can never be treated as current
 * against a missing guide/collocation cache.
 */
function digestCachedSurface(value: unknown): string {
  if (value === undefined || value === null) return 'absent';
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function createSampleSourceHash(input: SampleSourceIdentityInput): string {
  const payload: Record<string, unknown> = {
    task: input.task,
    type: normalizeWritingQuestionType(input.type),
    prompt: normalizeText(input.prompt),
    imageUrl: normalizeText(input.imageUrl),
    writingGuideDigest: digestCachedSurface(input.writingGuide),
    collocationDigest: digestCachedSurface(input.collocationSuggestions),
  };
  if (input.task === 'task1') {
    payload.visualInventoryDigest = digestCachedSurface(input.visualInventory);
  }
  return createHash('sha256')
    .update(JSON.stringify(payload))
    .digest('hex');
}
