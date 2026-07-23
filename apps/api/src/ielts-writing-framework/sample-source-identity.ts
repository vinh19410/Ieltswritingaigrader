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
}

function normalizeText(value: string | undefined): string {
  return value?.trim().replaceAll(/\s+/g, ' ') ?? '';
}

export function createSampleSourceHash(input: SampleSourceIdentityInput): string {
  return createHash('sha256')
    .update(JSON.stringify({
      task: input.task,
      type: normalizeWritingQuestionType(input.type),
      prompt: normalizeText(input.prompt),
      imageUrl: normalizeText(input.imageUrl),
    }))
    .digest('hex');
}
