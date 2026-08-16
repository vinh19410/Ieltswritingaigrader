import { Inject, Injectable } from '@nestjs/common';
import type { SampleEssayResponse } from '@writebuddy/contracts';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../database/database.constants';
import { IELTS_WRITING_FRAMEWORK_VERSION } from '../ielts-writing-framework/ielts-writing-framework';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { normalizeSampleEssaySections } from './sample-essay-model-output';
import type { SampleEssayFrameworkEntry, WritingQuestionSampleDoc } from './sample-essay-types';
import { SampleEssayFrameworkService } from './sample-essay-framework.service';
import { isOverviewFreeOfSpecificFigures } from '../ielts-writing-framework/ielts-writing-overview-figure-lint';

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
      if (question.task === 'task1') {
        const cleanFallback = this.firstCleanTask1Fallback(question);
        if (cleanFallback) return this.toResponse(questionId, question.task, cleanFallback);
        throw error;
      }
      // Task 2 can still serve the pre-framework essay when lazy generation
      // fails (paid provider errors, stubborn validation) — but only when the
      // legacy essay itself still normalizes; a 3-part legacy essay must not
      // swallow the generation error behind a format error.
      if (question.sampleEssay) {
        try {
          return this.toResponse(questionId, question.task, question.sampleEssay);
        } catch {
          throw error;
        }
      }
      throw error;
    }
    return this.toResponse(questionId, question.task, generated);
  }

  private firstCleanTask1Fallback(
    question: WritingQuestionSampleDoc,
  ): SampleEssayFrameworkEntry | WritingQuestionSampleDoc['sampleEssay'] | undefined {
    const frameworks = question.sampleEssayFrameworks ?? {};
    for (const [version, entry] of Object.entries(frameworks)) {
      if (version === IELTS_WRITING_FRAMEWORK_VERSION || !entry) continue;
      if (isOverviewFreeOfSpecificFigures(entry.sections)) return entry;
    }
    if (question.sampleEssay && isOverviewFreeOfSpecificFigures(question.sampleEssay.sections)) {
      return question.sampleEssay;
    }
    return undefined;
  }

  private currentEntry(question: WritingQuestionSampleDoc, version: string): SampleEssayFrameworkEntry | undefined {
    const entry = question.sampleEssayFrameworks?.[version];
    if (!entry || entry.sourceHash !== createSampleSourceHash(question)) return undefined;
    // Hash parity alone does not prove the cached sections match the current
    // framework shape (a 3-part Task 2 cache can carry a matching hash), so a
    // structurally invalid entry is a miss → lazy regeneration. Normalize-only
    // by design: word/sentence floors stay generate-time checks so a short
    // but structurally valid essay still cache-hits.
    try {
      this.normalizeSections(question.task, entry.sections);
      return entry;
    } catch {
      return undefined;
    }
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
