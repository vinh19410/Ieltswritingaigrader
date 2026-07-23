import type { EssaySubmission } from '@writebuddy/contracts';
import type { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import type { Db } from 'mongodb';
import { ObjectId } from 'mongodb';
import { normalizeWritingQuestionType } from '../ielts-writing-framework/ielts-writing-framework';
import {
  resolveQuestionVisualContentIdentity,
  type QuestionVisualContentResolver,
} from './question-visual-content-identity';

export interface SavedEssaySubmission extends EssaySubmission {
  questionSourceHash?: string;
}

export async function resolveSubmittedQuestionSourceHash(
  options: {
    configService: ConfigService;
    db: Db;
    essay: EssaySubmission;
    resolveVisualContent?: QuestionVisualContentResolver;
  },
): Promise<string | undefined> {
  const { configService, db, essay } = options;
  if (essay.task !== 'task1' || !essay.questionId || !ObjectId.isValid(essay.questionId)) return undefined;
  const question = await db.collection('writing_questions').findOne({
    _id: new ObjectId(essay.questionId),
    status: 'published',
  });
  if (!question || typeof question.imageUrl !== 'string' || !matchesQuestionSnapshot(question, essay)) {
    return undefined;
  }
  const visual = await (options.resolveVisualContent ?? resolveQuestionVisualContentIdentity)(question.imageUrl, {
    configuredHosts: configService.get<string>('SAMPLE_ESSAY_IMAGE_HOSTS'),
    defaultHosts: ['cms.youpass.vn'],
    r2PublicUrl: configService.get<string>('R2_PUBLIC_URL'),
  });
  return visual ? createQuestionSourceHash(question, visual.url, visual.contentHash) : undefined;
}

export function matchesQuestionSnapshot(
  question: Record<string, unknown>,
  essay: EssaySubmission,
): boolean {
  if (question.task !== essay.task || typeof question.type !== 'string' || typeof question.prompt !== 'string') {
    return false;
  }
  return normalizeWritingQuestionType(question.type) === normalizeWritingQuestionType(essay.type)
    && normalizeText(question.prompt) === normalizeText(essay.question);
}

export function createQuestionSourceHash(
  question: Record<string, unknown>,
  imageUrl: string,
  imageContentHash: string,
): string {
  return createHash('sha256').update(JSON.stringify({
    task: 'task1',
    type: normalizeWritingQuestionType(String(question.type)),
    prompt: normalizeText(String(question.prompt)),
    imageUrl: normalizeText(imageUrl),
    imageContentHash,
  })).digest('hex');
}

function normalizeText(value: string): string {
  return value.trim().replaceAll(/\s+/g, ' ');
}
