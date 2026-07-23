import { Inject, Injectable } from '@nestjs/common';
import type { SampleEssayResponse } from '@writebuddy/contracts';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { SAMPLE_ESSAY_FRAMEWORK_CONFIG_COLLECTION } from './sample-essay-framework-config';
import { normalizeSampleEssaySections } from './sample-essay-model-output';
import type { SampleEssayFrameworkConfigDoc, WritingQuestionSampleDoc } from './sample-essay-types';

const PUBLIC_STATUS = 'published';

@Injectable()
export class SampleEssayService {
  constructor(@Inject(MONGO_DB) private readonly db: Db) {}

  async getOrGenerateSampleEssay(questionId: string): Promise<SampleEssayResponse | null> {
    if (!ObjectId.isValid(questionId)) return null;

    const objectId = new ObjectId(questionId);
    const [config, question] = await Promise.all([
      this.db.collection<SampleEssayFrameworkConfigDoc>(SAMPLE_ESSAY_FRAMEWORK_CONFIG_COLLECTION).findOne({ _id: 'active' }),
      this.db.collection<WritingQuestionSampleDoc>('writing_questions').findOne({
        _id: objectId,
        status: PUBLIC_STATUS,
      }),
    ]);
    if (!question) return null;

    if (!config?.activeVersion) {
      if (!question.sampleEssay) throw new Error('Sample essay is not available');
      return this.toResponse(questionId, question.task, question.sampleEssay);
    }

    const entry = question.sampleEssayFrameworks?.[config.activeVersion];
    const sourceHash = createSampleSourceHash(question);
    if (!entry || entry.sourceHash !== sourceHash) {
      throw new Error('Sample essay is not available for the active framework');
    }

    return this.toResponse(questionId, question.task, entry);
  }

  private toResponse(
    questionId: string,
    task: string,
    cached: { sections: unknown[]; generatedAt: Date },
  ): SampleEssayResponse {
    return {
      questionId,
      sections: this.normalizeSections(task, cached.sections),
      generatedAt: cached.generatedAt.toISOString(),
    };
  }

  private normalizeSections(task: string, sections: unknown[]) {
    return normalizeSampleEssaySections(task, sections);
  }
}
