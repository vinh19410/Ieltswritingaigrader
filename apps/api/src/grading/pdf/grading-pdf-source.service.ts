import { Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  buildFullTestGradingPdfDocument,
  buildSingleGradingPdfDocument,
  type GradingPdfScope,
  type PdfExportDocument,
  type PdfExportGradingResult,
  type PdfExportQuestionSummary,
  type PdfExportTaskResult,
} from '@writebuddy/contracts';
import { Db, ObjectId } from 'mongodb';
import { MONGO_DB } from '../../database/database.constants';
import { FullTestSessionService } from './full-test-session.service';

interface LoadedSubmission {
  result: PdfExportGradingResult;
  essayContent: string | null;
  question: PdfExportQuestionSummary | null;
}

/**
 * Rebuilds the presentation document the browser used to assemble, reading only from Mongo so a
 * report can be regenerated long after the user closed the results screen.
 */
@Injectable()
export class GradingPdfSourceService {
  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly fullTestSessions: FullTestSessionService,
  ) {}

  async buildDocument(userId: string, scope: GradingPdfScope): Promise<PdfExportDocument> {
    return scope.scopeType === 'full-test'
      ? this.buildFullTestDocument(userId, scope.scopeId)
      : this.buildSingleDocument(userId, scope.scopeId);
  }

  private async buildSingleDocument(userId: string, submissionId: string): Promise<PdfExportDocument> {
    const loaded = await this.loadSubmission(userId, submissionId);
    if (!loaded) {
      throw new NotFoundException('Submission not found');
    }

    return buildSingleGradingPdfDocument({
      result: loaded.result,
      essayContent: loaded.essayContent,
      question: loaded.question,
    });
  }

  private async buildFullTestDocument(userId: string, sessionId: string): Promise<PdfExportDocument> {
    const session = await this.fullTestSessions.findOwned(userId, sessionId);
    if (!session) {
      throw new NotFoundException('Full test session not found');
    }

    const [task1, task2] = await Promise.all([
      session.task1SubmissionId ? this.loadSubmission(userId, session.task1SubmissionId) : null,
      session.task2SubmissionId ? this.loadSubmission(userId, session.task2SubmissionId) : null,
    ]);

    return buildFullTestGradingPdfDocument({
      task1Result: this.toTaskResult(task1, session.task1SubmissionId),
      task2Result: this.toTaskResult(task2, session.task2SubmissionId),
      task1EssayContent: task1?.essayContent,
      task2EssayContent: task2?.essayContent,
      task1Question: task1?.question,
      task2Question: task2?.question,
    });
  }

  /**
   * A task with no stored submission was skipped by the student, which reads as "no response".
   * A stored submission we failed to load is a genuine gap and stays null so the section renders
   * as unavailable instead of scoring zero.
   */
  private toTaskResult(
    loaded: LoadedSubmission | null,
    submissionId: string | null,
  ): PdfExportTaskResult | null {
    if (loaded) return loaded.result;
    return submissionId ? null : { status: 'no_response' };
  }

  private async loadSubmission(userId: string, submissionId: string): Promise<LoadedSubmission | null> {
    if (!ObjectId.isValid(submissionId)) return null;

    const essay = await this.db
      .collection('essays')
      .findOne({ _id: new ObjectId(submissionId), userId });
    if (!essay) return null;

    const grading = await this.db.collection('grading_results').findOne({ essayId: essay._id });
    if (!grading) return null;

    return {
      result: {
        overallBand: grading.overallBand,
        taskResponse: grading.taskResponse,
        coherenceCohesion: grading.coherenceCohesion,
        lexicalResource: grading.lexicalResource,
        grammaticalRange: grading.grammaticalRange,
        errors: grading.errors ?? [],
        wordCount: typeof grading.wordCount === 'number' ? grading.wordCount : essay.wordCount,
        wordCountWarning: grading.wordCountWarning ?? null,
        strengthsSummary: grading.strengthsSummary,
        fullEssayRewrite: grading.fullEssayRewrite,
      },
      essayContent: essay.content ?? null,
      question: {
        task: essay.task,
        type: essay.type,
        title: essay.question,
        prompt: essay.question,
      },
    };
  }
}
