import { Injectable, Inject } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import OpenAI from 'openai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import type { WritingGuideResponse, WritingGuideSection, WritingGuideItem } from '@writebuddy/contracts';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';

const PUBLIC_WRITING_QUESTION_STATUS = 'published';

interface WritingQuestionDoc {
  _id: ObjectId;
  task: string;
  type: string;
  title: string;
  prompt: string;
  status?: string;
  writingGuide?: {
    sections: WritingGuideSection[];
    generatedAt: Date;
  };
}

@Injectable()
export class WritingGuideService {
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

  async getOrGenerateGuide(questionId: string): Promise<WritingGuideResponse | null> {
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

    if (doc.writingGuide) {
      return {
        questionId,
        sections: doc.writingGuide.sections,
        generatedAt: doc.writingGuide.generatedAt.toISOString(),
      };
    }

    const sections = await this.generateWithAI(doc);

    const now = new Date();
    await collection.updateOne(
      { _id: objectId, status: PUBLIC_WRITING_QUESTION_STATUS },
      { $set: { writingGuide: { sections, generatedAt: now } } },
    );

    return { questionId, sections, generatedAt: now.toISOString() };
  }

  private async generateWithAI(question: WritingQuestionDoc): Promise<WritingGuideSection[]> {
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
        type: 'writing_guide',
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
      type: 'writing_guide',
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

    const sections = Array.isArray(parsed) ? parsed : (parsed as { sections?: unknown }).sections;
    if (!Array.isArray(sections) || sections.length === 0) {
      throw new Error('Invalid AI response format: expected non-empty array');
    }

    return (sections as Array<{ title: string; content?: string; items?: WritingGuideItem[] }>).map((s) => {
      const section: WritingGuideSection = { title: String(s.title), content: String(s.content ?? '') };
      if (Array.isArray(s.items) && s.items.length > 0) {
        section.items = s.items.map((item) => ({ label: String(item.label), text: String(item.text) }));
      }
      return section;
    });
  }

  private buildPrompt(question: WritingQuestionDoc): string {
    if (question.task === 'task1') {
      return `Bạn là giáo viên IELTS Writing. Viết hướng dẫn NGẮN GỌN cho đề Task 1 sau.
Trả về JSON: {"sections": [{title, content, items: [{label, text}]}]}

Quy tắc:
- content: tối đa 15 từ
- label: tối đa 5 từ
- text: tối đa 20 từ
- Mỗi phần 2-3 items

4 phần:
1. Giải thích đề
2. Định hướng viết Introduction
3. Định hướng viết Overview
4. Phân chia BODY

Đề bài: ${question.prompt}
Loại biểu đồ: ${question.type}

Viết tiếng Việt, giữ thuật ngữ IELTS tiếng Anh.`;
    }

    return `Bạn là giáo viên IELTS Writing. Viết hướng dẫn NGẮN GỌN cho đề Task 2 sau.
Trả về JSON: {"sections": [{title, content, items: [{label, text}]}]}

Quy tắc:
- content: tối đa 15 từ
- label: tối đa 5 từ
- text: tối đa 20 từ
- Mỗi phần 2-3 items

4 phần:
1. Phân tích đề
2. Định hướng viết Introduction
3. Định hướng viết Body
4. Định hướng viết Conclusion

Đề bài: ${question.prompt}
Dạng đề: ${question.type}

Viết tiếng Việt, giữ thuật ngữ IELTS tiếng Anh.`;
  }
}
