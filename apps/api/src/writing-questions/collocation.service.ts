import { Injectable, Inject } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import type { CollocationSuggestionsResponse, CollocationGroup } from '@writebuddy/contracts';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';

const PUBLIC_WRITING_QUESTION_STATUS = 'published';

interface WritingQuestionDoc {
  _id: ObjectId;
  task: string;
  type: string;
  prompt: string;
  status?: string;
  collocationSuggestions?: {
    groups: unknown;
    generatedAt: Date;
  };
}

@Injectable()
export class CollocationService {
  private readonly openai: OpenAI;
  private readonly model: string;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }
    const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
    this.model = this.configService.get<string>('OPENAI_MODEL', 'gpt-4o-mini');
    this.openai = new OpenAI({ apiKey, baseURL });
  }

  async getOrGenerateSuggestions(questionId: string): Promise<CollocationSuggestionsResponse | null> {
    const collection = this.db.collection<WritingQuestionDoc>('writing_questions');

    let objectId: ObjectId;
    try {
      objectId = new ObjectId(questionId);
    } catch {
      return null;
    }

    const doc = await collection.findOne({
      _id: objectId,
      status: PUBLIC_WRITING_QUESTION_STATUS,
    });
    if (!doc) return null;

    const cachedGroups = doc.collocationSuggestions
      ? toCurrentCollocationGroups(doc.collocationSuggestions.groups)
      : null;
    if (doc.collocationSuggestions && cachedGroups) {
      return {
        questionId,
        groups: cachedGroups,
        generatedAt: doc.collocationSuggestions.generatedAt.toISOString(),
      };
    }

    const groups = await this.generateWithAI(doc);

    const now = new Date();
    await collection.updateOne(
      { _id: objectId, status: PUBLIC_WRITING_QUESTION_STATUS },
      { $set: { collocationSuggestions: { groups, generatedAt: now } } },
    );

    return { questionId, groups, generatedAt: now.toISOString() };
  }

  private async generateWithAI(question: WritingQuestionDoc): Promise<CollocationGroup[]> {
    const prompt = this.buildPrompt(question);
    const startTime = Date.now();

    let response: OpenAI.Chat.Completions.ChatCompletion;
    try {
      response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        // OPENAI_MODEL is a reasoning model (gpt-5.6-luna): reasoning tokens count
        // against this budget, so headroom over the pre-reasoning 1024 avoids empty output.
        max_completion_tokens: 6000,
      });
    } catch (err) {
      const latencyMs = Date.now() - startTime;
      this.aiUsageLogService.logUsage({
        userId: 'system',
        type: 'collocation_suggestions',
        referenceId: question._id,
        model: this.model,
        promptTokens: 0,
        completionTokens: 0,
        totalTokens: 0,
        latencyMs,
        success: false,
        error: err instanceof Error ? err.message : String(err),
      });
      throw err;
    }

    const latencyMs = Date.now() - startTime;
    this.aiUsageLogService.logUsage({
      userId: 'system',
      type: 'collocation_suggestions',
      referenceId: question._id,
      model: this.model,
      promptTokens: response.usage?.prompt_tokens ?? 0,
      completionTokens: response.usage?.completion_tokens ?? 0,
      totalTokens: response.usage?.total_tokens ?? 0,
      latencyMs,
      success: true,
    });

    const text = response.choices[0]?.message?.content;
    if (!text) {
      throw new Error('Empty response from OpenAI');
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Failed to parse AI response as JSON: ${text.slice(0, 200)}`);
    }

    const groups = (parsed as { groups?: unknown }).groups;
    return parseCollocationGroups(groups);
  }

  private buildPrompt(question: WritingQuestionDoc): string {
    if (question.task === 'task1') {
      return `Bạn là giáo viên IELTS Writing. Gợi ý collocations NGẮN GỌN cho đề Task 1 sau.
Trả về JSON: {"groups": [{"category": "...", "items": [{"phrase": "...", "meaning": "..."}]}]}

Quy tắc:
- 5-6 groups, mỗi group 4-6 items
- items là mảng object JSON: {"phrase": "English collocation (2-5 từ)", "meaning": "nghĩa tiếng Việt ngắn gọn (≤5 từ)"}
- category là tiếng Việt mô tả mục đích sử dụng

Đề bài: ${question.prompt}
Loại biểu đồ: ${question.type}`;
    }

    return `Bạn là giáo viên IELTS Writing. Gợi ý collocations NGẮN GỌN cho đề Task 2 sau.
Trả về JSON: {"groups": [{"category": "...", "items": [{"phrase": "...", "meaning": "..."}]}]}

Quy tắc:
- 5-6 groups, mỗi group 4-6 items
- items là mảng object JSON: {"phrase": "English collocation (2-5 từ)", "meaning": "nghĩa tiếng Việt ngắn gọn (≤5 từ)"}
- category là tiếng Việt mô tả mục đích sử dụng

Đề bài: ${question.prompt}
Dạng đề: ${question.type}`;
  }
}

function toCurrentCollocationGroups(groups: unknown): CollocationGroup[] | null {
  try {
    return parseCollocationGroups(groups);
  } catch {
    return null;
  }
}

function parseCollocationGroups(groups: unknown): CollocationGroup[] {
  if (!Array.isArray(groups) || groups.length === 0) {
    throw new Error('Invalid AI response format: expected non-empty groups array');
  }

  return groups.map((group) => {
    if (!isRecord(group) || typeof group.category !== 'string') {
      throw new Error('Invalid AI response format: expected group category');
    }

    const category = group.category.trim();
    if (!category || !Array.isArray(group.items) || group.items.length === 0) {
      throw new Error('Invalid AI response format: expected non-empty category and items');
    }

    return {
      category,
      items: group.items.map(parseCollocationItem),
    };
  });
}

function parseCollocationItem(item: unknown) {
  if (!isRecord(item) || typeof item.phrase !== 'string' || typeof item.meaning !== 'string') {
    throw new Error('Invalid AI response format: expected item phrase and meaning');
  }

  const phrase = item.phrase.trim();
  const meaning = item.meaning.trim();
  if (!phrase || !meaning) {
    throw new Error('Invalid AI response format: expected non-empty item phrase and meaning');
  }

  return { phrase, meaning };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
