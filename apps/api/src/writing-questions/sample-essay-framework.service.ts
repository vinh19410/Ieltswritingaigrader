import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { MONGO_DB } from '../database/database.constants';
import { validateConfiguredMultimodalSource } from '../ielts-writing-framework/multimodal-source-policy';
import { createSampleSourceHash } from '../ielts-writing-framework/sample-source-identity';
import { runValidatedWritingGeneration } from '../ielts-writing-framework/validated-writing-generation';
import { createGradingOpenAiClient } from '../grading/grading-openai-runtime';
import { parseGeneratedSampleEssay } from './sample-essay-model-output';
import {
  activateSampleEssayFramework,
  rollbackSampleEssayFramework,
} from './sample-essay-framework-config';
import { buildSampleEssayMessages } from './sample-essay-prompt-builder';
import type { WritingQuestionSampleDoc } from './sample-essay-types';

const PUBLIC_STATUS = 'published';
// OPENAI_MODEL is a reasoning model (gpt-5.6-luna): reasoning tokens count against
// this budget on top of the generated framework, so it carries headroom over 3000.
const MAX_COMPLETION_TOKENS = 8000;

export interface SampleEssayPrewarmResult {
  status: 'cached' | 'generated' | 'failed';
  reason?: string;
}

@Injectable()
export class SampleEssayFrameworkService {
  private openai: OpenAI;
  private readonly model: string;
  private readonly inFlight = new Map<string, Promise<SampleEssayPrewarmResult>>();

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) throw new Error('OPENAI_API_KEY environment variable is required');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.openai = createGradingOpenAiClient({
      apiKey,
      baseURL: this.configService.get<string>('OPENAI_BASE_URL'),
    });
  }

  async prewarmQuestion(questionId: string, version: string): Promise<SampleEssayPrewarmResult> {
    assertFrameworkVersion(version);
    const key = `${questionId}:${version}`;
    const existing = this.inFlight.get(key);
    if (existing) return existing;

    const promise = this.prewarmQuestionInternal(questionId, version).finally(() => this.inFlight.delete(key));
    this.inFlight.set(key, promise);
    return promise;
  }

  async prewarmFramework(version: string, apply: boolean) {
    assertFrameworkVersion(version);
    const questions = await this.db.collection<WritingQuestionSampleDoc>('writing_questions')
      .find({ status: PUBLIC_STATUS })
      .toArray();
    const summary = { total: questions.length, cached: 0, generated: 0, failed: 0, wouldGenerate: 0 };

    for (const question of questions) {
      if (!apply) {
        if (this.hasCurrentEntry(question, version)) summary.cached += 1;
        else summary.wouldGenerate += 1;
        continue;
      }
      const result = await this.prewarmQuestion(question._id.toString(), version);
      summary[result.status] += 1;
    }
    return summary;
  }

  async activateFramework(version: string): Promise<boolean> {
    assertFrameworkVersion(version);
    const inventory = await this.prewarmFramework(version, false);
    if (inventory.wouldGenerate > 0) throw new Error(`Cannot activate incomplete framework: missing=${inventory.wouldGenerate}`);

    return activateSampleEssayFramework(this.db, version);
  }

  async rollbackFramework(): Promise<string | null> {
    return rollbackSampleEssayFramework(this.db);
  }

  private async prewarmQuestionInternal(questionId: string, version: string): Promise<SampleEssayPrewarmResult> {
    if (!ObjectId.isValid(questionId)) return { status: 'failed', reason: 'invalid question id' };
    const collection = this.db.collection<WritingQuestionSampleDoc>('writing_questions');
    const question = await collection.findOne({ _id: new ObjectId(questionId), status: PUBLIC_STATUS });
    if (!question) return { status: 'failed', reason: 'question not found' };
    if (this.hasCurrentEntry(question, version)) return { status: 'cached' };

    const imageUrl = question.task === 'task1' ? this.validateTask1Image(question.imageUrl) : undefined;
    if (question.task === 'task1' && !imageUrl) return { status: 'failed', reason: 'missing or invalid Task 1 visual' };

    const responses = new Map<string, OpenAI.Chat.Completions.ChatCompletion>();
    const generated = await runValidatedWritingGeneration({
      callModel: async ({ attemptKind, previousIssues }) => {
        const response = await this.openai.chat.completions.create({
          model: this.model,
          messages: buildSampleEssayMessages(question, imageUrl, attemptKind === 'repair' ? previousIssues : []),
          response_format: { type: 'json_object' },
          max_completion_tokens: MAX_COMPLETION_TOKENS,
        });
        responses.set(attemptKind, response);
        return response.choices[0]?.message?.content ?? '';
      },
      validate: (text) => {
        const result = parseGeneratedSampleEssay(question.task, text);
        return result.ok
          ? { ok: true as const, value: result.sections }
          : { ok: false as const, issues: result.issues };
      },
      onAttempt: async (event) => {
        const response = responses.get(event.attemptKind);
        await this.aiUsageLogService.logUsageAsync({
          userId: 'system',
          type: 'sample_essay',
          referenceId: question._id,
          model: this.model,
          promptTokens: response?.usage?.prompt_tokens ?? 0,
          completionTokens: response?.usage?.completion_tokens ?? 0,
          totalTokens: response?.usage?.total_tokens ?? 0,
          latencyMs: event.latencyMs,
          success: event.validationOutcome === 'valid',
          error: event.validationOutcome === 'valid' ? undefined : event.issues.join(',').slice(0, 300),
          frameworkVersion: version,
          attemptKind: event.attemptKind,
          validationOutcome: event.validationOutcome,
        });
      },
    });

    const sourceHash = createSampleSourceHash(question);
    const imageFilter = question.imageUrl === undefined ? { $exists: false } : question.imageUrl;
    const result = await collection.updateOne(
      {
        _id: question._id,
        status: PUBLIC_STATUS,
        task: question.task,
        type: question.type,
        prompt: question.prompt,
        imageUrl: imageFilter,
      },
      {
        $set: {
          [`sampleEssayFrameworks.${version}`]: {
            sourceHash,
            sections: generated.value,
            generatedAt: new Date(),
          },
        },
      },
    );
    return result.matchedCount === 1
      ? { status: 'generated' }
      : { status: 'failed', reason: 'question source changed during generation' };
  }

  private hasCurrentEntry(question: WritingQuestionSampleDoc, version: string): boolean {
    const entry = question.sampleEssayFrameworks?.[version];
    if (!entry || entry.sourceHash !== createSampleSourceHash(question)) return false;
    return parseGeneratedSampleEssay(
      question.task,
      JSON.stringify({ sections: entry.sections }),
    ).ok;
  }

  private validateTask1Image(imageUrl: string | undefined): string | undefined {
    if (!imageUrl) return undefined;
    const policy = validateConfiguredMultimodalSource(imageUrl, {
      configuredHosts: this.configService.get<string>('SAMPLE_ESSAY_IMAGE_HOSTS'),
      defaultHosts: ['cms.youpass.vn'],
      r2PublicUrl: this.configService.get<string>('R2_PUBLIC_URL'),
    });
    return policy.ok ? policy.url : undefined;
  }
}

function assertFrameworkVersion(version: string): void {
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(version)) throw new Error('Invalid framework version');
}
