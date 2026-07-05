import { Injectable, Inject, NotFoundException } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import {
  prepareImprovedEssayCollocationsForRewrite,
  type ImprovedEssayCollocation,
  type SubmissionListItem,
  type SubmissionDetail,
  type PaginatedResponse,
} from '@writebuddy/contracts';

@Injectable()
export class SubmissionsService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async findAll(userId: string, page: number, limit: number): Promise<PaginatedResponse<SubmissionListItem>> {
    const skip = (page - 1) * limit;

    const [items, total] = await Promise.all([
      this.db.collection('essays').aggregate([
        { $match: { userId } },
        { $sort: { submittedAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'grading_results',
            localField: '_id',
            foreignField: 'essayId',
            as: 'grading',
          },
        },
        { $unwind: { path: '$grading', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            id: { $toString: '$_id' },
            questionId: 1,
            questionSnippet: { $substrCP: ['$question', 0, 100] },
            task: 1,
            type: 1,
            overallBand: { $ifNull: ['$grading.overallBand', 0] },
            taskResponse: { $ifNull: ['$grading.taskResponse.band', 0] },
            coherenceCohesion: { $ifNull: ['$grading.coherenceCohesion.band', 0] },
            lexicalResource: { $ifNull: ['$grading.lexicalResource.band', 0] },
            grammaticalRange: { $ifNull: ['$grading.grammaticalRange.band', 0] },
            wordCount: 1,
            submittedAt: { $dateToString: { format: '%Y-%m-%dT%H:%M:%S.%LZ', date: '$submittedAt' } },
          },
        },
      ]).toArray() as Promise<SubmissionListItem[]>,
      this.db.collection('essays').countDocuments({ userId }),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findByQuestion(userId: string, questionId: string, page: number, limit: number): Promise<PaginatedResponse<SubmissionListItem>> {
    const skip = (page - 1) * limit;
    const filter = { userId, questionId };

    const [items, total] = await Promise.all([
      this.db.collection('essays').aggregate([
        { $match: filter },
        { $sort: { submittedAt: -1 } },
        { $skip: skip },
        { $limit: limit },
        {
          $lookup: {
            from: 'grading_results',
            localField: '_id',
            foreignField: 'essayId',
            as: 'grading',
          },
        },
        { $unwind: { path: '$grading', preserveNullAndEmptyArrays: true } },
        {
          $project: {
            id: { $toString: '$_id' },
            questionId: 1,
            questionSnippet: { $substrCP: ['$question', 0, 100] },
            task: 1,
            type: 1,
            overallBand: { $ifNull: ['$grading.overallBand', 0] },
            taskResponse: { $ifNull: ['$grading.taskResponse.band', 0] },
            coherenceCohesion: { $ifNull: ['$grading.coherenceCohesion.band', 0] },
            lexicalResource: { $ifNull: ['$grading.lexicalResource.band', 0] },
            grammaticalRange: { $ifNull: ['$grading.grammaticalRange.band', 0] },
            wordCount: 1,
            submittedAt: { $dateToString: { format: '%Y-%m-%dT%H:%M:%S.%LZ', date: '$submittedAt' } },
          },
        },
      ]).toArray() as Promise<SubmissionListItem[]>,
      this.db.collection('essays').countDocuments(filter),
    ]);

    return { items, total, page, limit, totalPages: Math.ceil(total / limit) };
  }

  async findOne(userId: string, submissionId: string): Promise<SubmissionDetail> {
    if (!ObjectId.isValid(submissionId)) {
      throw new NotFoundException('Submission not found');
    }

    const essay = await this.db.collection('essays').findOne({
      _id: new ObjectId(submissionId),
      userId,
    });

    if (!essay) {
      throw new NotFoundException('Submission not found');
    }

    const grading = await this.db.collection('grading_results').findOne({ essayId: essay._id });

    const rewriteCache = getReplayableRewriteCache(grading);

    return {
      id: essay._id.toHexString(),
      essay: {
        content: essay.content,
        question: essay.question,
        task: essay.task,
        type: essay.type,
        ...(essay.questionId && { questionId: essay.questionId }),
      },
      wordCount: essay.wordCount,
      submittedAt: essay.submittedAt.toISOString(),
      gradingResult: grading
        ? {
            overallBand: grading.overallBand,
            taskResponse: grading.taskResponse,
            coherenceCohesion: grading.coherenceCohesion,
            lexicalResource: grading.lexicalResource,
            grammaticalRange: grading.grammaticalRange,
            errors: grading.errors,
            ...(grading.paragraphFeedback && { paragraphFeedback: grading.paragraphFeedback }),
            ...(grading.vocabularyEnhancements && { vocabularyEnhancements: grading.vocabularyEnhancements }),
            ...(rewriteCache && {
              fullEssayRewrite: rewriteCache.fullEssayRewrite,
              improvedEssayCollocations: rewriteCache.improvedEssayCollocations,
            }),
            submissionId: essay._id.toHexString(),
          }
        : null,
      gradedAt: grading?.gradedAt?.toISOString() ?? null,
    };
  }
}

function getReplayableRewriteCache(grading: Record<string, unknown> | null): {
  fullEssayRewrite: string;
  improvedEssayCollocations: ImprovedEssayCollocation[];
} | null {
  if (!grading || typeof grading.fullEssayRewrite !== 'string' || !Array.isArray(grading.improvedEssayCollocations)) {
    return null;
  }

  const parsedCollocations = grading.improvedEssayCollocations.filter(isImprovedEssayCollocation);
  if (parsedCollocations.length !== grading.improvedEssayCollocations.length) return null;

  const prepared = prepareImprovedEssayCollocationsForRewrite(grading.fullEssayRewrite, parsedCollocations);
  if (prepared.collocations.length !== 10 || prepared.missingPhrases.length > 0) return null;

  return {
    fullEssayRewrite: grading.fullEssayRewrite,
    improvedEssayCollocations: prepared.collocations,
  };
}

function isImprovedEssayCollocation(value: unknown): value is ImprovedEssayCollocation {
  if (!value || typeof value !== 'object') return false;

  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.phrase === 'string' &&
    typeof candidate.phonetic === 'string' &&
    typeof candidate.meaningVi === 'string'
  );
}
