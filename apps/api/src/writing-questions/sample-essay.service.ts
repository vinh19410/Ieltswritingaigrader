import { Inject, Injectable } from '@nestjs/common';
import type { SampleEssayResponse } from '@writebuddy/contracts';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { normalizeSampleEssaySections } from './sample-essay-model-output';
import type { SampleEssayFrameworkEntry, WritingQuestionSampleDoc } from './sample-essay-types';
import { SampleEssayFrameworkService } from './sample-essay-framework.service';

const PUBLIC_STATUS = 'published';

@Injectable()
export class SampleEssayService {
  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly frameworkService: SampleEssayFrameworkService,
  ) {}

  /**
   * Serve the cached sample essay for the framework version compiled into this
   * process; a missing or stale entry triggers one lazy generation (deduped
   * across concurrent callers) that persists the entry for later reads.
   */
  async getOrGenerateSampleEssay(questionId: string): Promise<SampleEssayResponse | null> {
    if (!ObjectId.isValid(questionId)) return null;

    const question = await this.db.collection<WritingQuestionSampleDoc>('writing_questions').findOne({
      _id: new ObjectId(questionId),
      status: PUBLIC_STATUS,
    });
    if (!question) return null;

    const version = IELTS_WRITING_FRAMEWORK_VERSION;
    const entry = this.currentEntry(question, version);
    if (entry) return this.toResponse(questionId, question.task, entry);

    let generated: SampleEssayFrameworkEntry;
    try {
      generated = await this.frameworkService.generateOnDemand(questionId, version);
    } catch (error) {
      // Keep serving the pre-framework essay instead of a hard 503 when lazy
      // generation fails (paid provider errors, stubborn validation).
      if (question.sampleEssay) return this.toResponse(questionId, question.task, question.sampleEssay);
      throw error;
    }
    return this.toResponse(questionId, question.task, generated);
  }

  private currentEntry(question: WritingQuestionSampleDoc, version: string): SampleEssayFrameworkEntry | undefined {
    const entry = question.sampleEssayFrameworks?.[version];
    if (!entry || entry.sourceHash !== createSampleSourceHash(question)) return undefined;
    return entry;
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
