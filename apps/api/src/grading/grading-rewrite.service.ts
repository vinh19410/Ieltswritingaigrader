import { Injectable, Inject, InternalServerErrorException, Logger, NotFoundException } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import { createGradingOpenAiClient } from './grading-openai-runtime';
import { buildFullEssayRewritePrompt } from './grading-rewrite-prompt-builder';
import type { EssaySubmission } from '@writebuddy/contracts';

const REWRITE_MAX_COMPLETION_TOKENS = 2000;

@Injectable()
export class GradingRewriteService {
  private readonly openai: OpenAI;
  private readonly model: string;
  private readonly logger = new Logger(GradingRewriteService.name);

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.openai = createGradingOpenAiClient({ apiKey, baseURL });
  }

  async generateFullEssayRewrite(userId: string, submissionId: string): Promise<{ fullEssayRewrite: string }> {
    if (!ObjectId.isValid(submissionId)) {
      throw new NotFoundException('Submission not found');
    }

    const essayId = new ObjectId(submissionId);
    const essay = await this.db.collection('essays').findOne({ _id: essayId, userId });
    if (!essay) {
      throw new NotFoundException('Submission not found');
    }

    const grading = await this.db.collection('grading_results').findOne({ essayId });
    if (!grading) {
      throw new NotFoundException('Submission not found');
    }

    // Return cached rewrite if already generated
    if (grading.fullEssayRewrite) {
      return { fullEssayRewrite: grading.fullEssayRewrite };
    }

    const essaySubmission: EssaySubmission = {
      content: essay.content,
      question: essay.question,
      task: essay.task,
      type: essay.type,
      ...(essay.questionId && { questionId: essay.questionId }),
    };

    const { system, user } = buildFullEssayRewritePrompt(essaySubmission);

    let rewriteText = '';
    try {
      const response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        max_completion_tokens: REWRITE_MAX_COMPLETION_TOKENS,
      });
      rewriteText = response.choices[0]?.message?.content ?? '';
    } catch (err) {
      this.logger.error('OpenAI rewrite generation failed', err);
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    if (!rewriteText.trim()) {
      throw new InternalServerErrorException('Essay rewrite generation failed. Please try again later.');
    }

    await this.db.collection('grading_results').updateOne(
      { essayId },
      { $set: { fullEssayRewrite: rewriteText } },
    );

    return { fullEssayRewrite: rewriteText };
  }
}
