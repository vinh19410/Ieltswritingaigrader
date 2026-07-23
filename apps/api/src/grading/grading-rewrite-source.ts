import type { ConfigService } from '@nestjs/config';
import type { Db } from 'mongodb';
import { ObjectId } from 'mongodb';
import {
  createQuestionSourceHash,
  matchesQuestionSnapshot,
  type SavedEssaySubmission,
} from './grading-question-source-identity';
import {
  resolveQuestionVisualContentIdentity,
  type QuestionVisualContentResolver,
} from './question-visual-content-identity';

export interface GradingRewriteSource {
  imageUrl?: string;
  sourceHash?: string;
  sourceCompleteness: 'verified_visual' | 'text_only' | 'unverifiable';
}

export async function resolveGradingRewriteSource(options: {
  configService: ConfigService;
  db: Db;
  essay: SavedEssaySubmission;
  resolveVisualContent?: QuestionVisualContentResolver;
}): Promise<GradingRewriteSource> {
  const { configService, db, essay } = options;
  if (essay.task !== 'task1') return { sourceCompleteness: 'text_only' };
  if (!essay.questionId || !ObjectId.isValid(essay.questionId)) {
    return { sourceCompleteness: 'unverifiable' };
  }

  const question = await db.collection('writing_questions').findOne({
    _id: new ObjectId(essay.questionId),
    status: 'published',
  });
  if (!question || typeof question.imageUrl !== 'string' || !matchesQuestionSnapshot(question, essay)) {
    return { sourceCompleteness: 'unverifiable' };
  }

  const visual = await (options.resolveVisualContent ?? resolveQuestionVisualContentIdentity)(question.imageUrl, {
    configuredHosts: configService.get<string>('SAMPLE_ESSAY_IMAGE_HOSTS'),
    defaultHosts: ['cms.youpass.vn'],
    r2PublicUrl: configService.get<string>('R2_PUBLIC_URL'),
  });
  if (!visual) return { sourceCompleteness: 'unverifiable' };
  const sourceHash = createQuestionSourceHash(question, visual.url, visual.contentHash);
  if (!essay.questionSourceHash || essay.questionSourceHash !== sourceHash) {
    return { sourceCompleteness: 'unverifiable' };
  }

  return {
    imageUrl: visual.dataUrl,
    sourceHash,
    sourceCompleteness: 'verified_visual',
  };
}
