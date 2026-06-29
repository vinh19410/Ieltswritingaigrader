import { Injectable, Inject } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import type { SampleEssayResponse, SampleEssaySection } from '@writebuddy/contracts';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import { MONGO_DB } from '../database/database.constants';

const PUBLIC_WRITING_QUESTION_STATUS = 'published';
const SECTION_IDS_BY_TASK = {
  task1: ['introduction', 'overview', 'body1', 'body2'],
  task2: ['introduction', 'body1', 'body2', 'conclusion'],
} as const;

interface WritingQuestionDoc {
  _id: ObjectId;
  task: string;
  type: string;
  title: string;
  prompt: string;
  status?: string;
  sampleEssay?: {
    sections: SampleEssaySection[];
    generatedAt: Date;
  };
}

@Injectable()
export class SampleEssayService {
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

  async getOrGenerateSampleEssay(questionId: string): Promise<SampleEssayResponse | null> {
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

    if (doc.sampleEssay) {
      return {
        questionId,
        sections: this.normalizeSections(doc.task, doc.sampleEssay.sections),
        generatedAt: doc.sampleEssay.generatedAt.toISOString(),
      };
    }

    const sections = await this.generateWithAI(doc);
    const now = new Date();

    await collection.updateOne(
      { _id: objectId, status: PUBLIC_WRITING_QUESTION_STATUS },
      { $set: { sampleEssay: { sections, generatedAt: now } } },
    );

    return { questionId, sections, generatedAt: now.toISOString() };
  }

  private async generateWithAI(question: WritingQuestionDoc): Promise<SampleEssaySection[]> {
    const prompt = this.buildPrompt(question);
    const startTime = Date.now();

    let response: OpenAI.Chat.Completions.ChatCompletion;
    try {
      response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
        max_completion_tokens: 2048,
      });
    } catch (err) {
      this.logUsage(question, startTime, false, err);
      throw err;
    }

    this.logUsage(question, startTime, true, undefined, response);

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

    const sections = (parsed as { sections?: unknown }).sections;
    if (!Array.isArray(sections) || sections.length === 0) {
      throw new Error('Invalid AI response format: expected non-empty sections array');
    }

    return this.normalizeSections(question.task, sections);
  }

  private normalizeSections(task: string, sections: unknown[]): SampleEssaySection[] {
    const expectedIds = this.getExpectedSectionIds(task);
    const expectedIdSet = new Set(expectedIds);
    const sectionMap = new Map<string, string>();
    const duplicateIds = new Set<string>();
    const extraIds = new Set<string>();

    for (const section of sections as Array<{ id?: unknown; content?: unknown }>) {
      const id = String(section.id);
      if (sectionMap.has(id)) {
        duplicateIds.add(id);
      }
      if (!expectedIdSet.has(id)) {
        extraIds.add(id);
      }
      sectionMap.set(id, String(section.content ?? '').trim());
    }

    if (sections.length !== expectedIds.length || duplicateIds.size > 0 || extraIds.size > 0) {
      const details = [
        duplicateIds.size > 0 ? `duplicate: ${Array.from(duplicateIds).join(', ')}` : '',
        extraIds.size > 0 ? `extra: ${Array.from(extraIds).join(', ')}` : '',
      ].filter(Boolean);
      throw new Error(`Invalid AI response format: section ids must match ${expectedIds.join(', ')}${details.length ? ` (${details.join('; ')})` : ''}`);
    }

    const missingIds = expectedIds.filter((id) => !sectionMap.has(id) || !sectionMap.get(id));
    if (missingIds.length > 0) {
      throw new Error(`Invalid AI response format: missing sample sections ${missingIds.join(', ')}`);
    }

    return expectedIds.map((id) => ({
      id,
      content: sectionMap.get(id) ?? '',
    }));
  }

  private getExpectedSectionIds(task: string): string[] {
    if (task === 'task1' || task === 'task2') {
      return [...SECTION_IDS_BY_TASK[task]];
    }
    throw new Error(`Unsupported writing task: ${task}`);
  }

  private logUsage(
    question: WritingQuestionDoc,
    startTime: number,
    success: boolean,
    err?: unknown,
    response?: OpenAI.Chat.Completions.ChatCompletion,
  ): void {
    const latencyMs = Date.now() - startTime;
    const usage = {
      userId: 'system',
      type: 'sample_essay',
      referenceId: question._id,
      model: this.model,
      promptTokens: response?.usage?.prompt_tokens ?? 0,
      completionTokens: response?.usage?.completion_tokens ?? 0,
      totalTokens: response?.usage?.total_tokens ?? 0,
      latencyMs,
      success,
    } as const;

    if (err) {
      this.aiUsageLogService.logUsage({
        ...usage,
        error: err instanceof Error ? err.message : String(err),
      });
      return;
    }

    this.aiUsageLogService.logUsage(usage);
  }

  private buildPrompt(question: WritingQuestionDoc): string {
    const expectedIds = this.getExpectedSectionIds(question.task);
    const sectionJson = expectedIds.map((id) => ({ id, content: '...' }));

    if (question.task === 'task1') {
      return `Bạn là giáo viên IELTS Writing. Viết bài mẫu Task 1 band 7.0+ cho đề sau.
Trả về JSON đúng cấu trúc: {"sections": ${JSON.stringify(sectionJson)}}

Quy tắc:
- Chỉ dùng các id này, đúng thứ tự: ${expectedIds.join(', ')}
- content là tiếng Anh học thuật, không dùng markdown
- Introduction: 1-2 câu; Overview: 2-3 câu; mỗi Body: 70-100 từ

Đề bài: ${question.prompt}
Loại biểu đồ: ${question.type}`;
    }

    return `Bạn là giáo viên IELTS Writing. Viết bài mẫu Task 2 band 7.0+ cho đề sau.
Trả về JSON đúng cấu trúc: {"sections": ${JSON.stringify(sectionJson)}}

Quy tắc:
- Chỉ dùng các id này, đúng thứ tự: ${expectedIds.join(', ')}
- content là tiếng Anh học thuật, không dùng markdown
- Mỗi đoạn 80-120 từ

Đề bài: ${question.prompt}
Dạng đề: ${question.type}`;
  }
}
