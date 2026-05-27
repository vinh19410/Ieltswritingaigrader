import { Injectable, Inject } from '@nestjs/common';
import { Db, ObjectId } from 'mongodb';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { ConfigService } from '@nestjs/config';
import { MONGO_DB } from '../database/database.constants';
import type { WritingGuideResponse, WritingGuideSection } from '@ielts-writing-ai-grader/contracts';

interface WritingQuestionDoc {
  _id: ObjectId;
  task: string;
  type: string;
  title: string;
  prompt: string;
  writingGuide?: {
    sections: WritingGuideSection[];
    generatedAt: Date;
  };
}

@Injectable()
export class WritingGuideService {
  private readonly genAI: GoogleGenerativeAI;

  constructor(
    @Inject(MONGO_DB) private readonly db: Db,
    private readonly configService: ConfigService,
  ) {
    const apiKey = this.configService.get<string>('GEMINI_API_KEY');
    if (!apiKey) {
      throw new Error('GEMINI_API_KEY environment variable is required');
    }
    this.genAI = new GoogleGenerativeAI(apiKey);
  }

  async getOrGenerateGuide(questionId: string): Promise<WritingGuideResponse | null> {
    const collection = this.db.collection<WritingQuestionDoc>('writing_questions');

    let objectId: ObjectId;
    try {
      objectId = new ObjectId(questionId);
    } catch {
      return null;
    }

    const doc = await collection.findOne({ _id: objectId });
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
      { _id: objectId },
      { $set: { writingGuide: { sections, generatedAt: now } } },
    );

    return { questionId, sections, generatedAt: now.toISOString() };
  }

  private async generateWithAI(question: WritingQuestionDoc): Promise<WritingGuideSection[]> {
    const model = this.genAI.getGenerativeModel({ model: 'gemini-2.0-flash' });
    const prompt = this.buildPrompt(question);

    const result = await model.generateContent({
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
      },
    });

    const text = result.response.text();

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new Error(`Failed to parse AI response as JSON: ${text.slice(0, 200)}`);
    }

    if (!Array.isArray(parsed) || parsed.length === 0) {
      throw new Error('Invalid AI response format: expected non-empty array');
    }

    return (parsed as WritingGuideSection[]).map((s) => ({ title: String(s.title), content: String(s.content) }));
  }

  private buildPrompt(question: WritingQuestionDoc): string {
    if (question.task === 'task1') {
      return `Bạn là giáo viên IELTS Writing. Dựa vào đề bài Task 1 sau, hãy viết hướng dẫn cụ thể cho học sinh gồm 4 phần.
Trả về JSON array gồm 4 objects, mỗi object có "title" và "content".

Cấu trúc:
1. Introduction - Cách paraphrase đề bài này cụ thể
2. Overview - Những xu hướng/đặc điểm nổi bật cần nêu
3. Body 1 - Nhóm dữ liệu nào nên mô tả trước, cách triển khai
4. Body 2 - Nhóm dữ liệu còn lại, cách so sánh

Đề bài: ${question.prompt}
Loại biểu đồ: ${question.type}

Viết bằng tiếng Việt, giữ nguyên thuật ngữ IELTS bằng tiếng Anh (Introduction, Overview, Body).`;
    }

    return `Bạn là giáo viên IELTS Writing. Dựa vào đề bài Task 2 sau, hãy viết hướng dẫn cụ thể cho học sinh gồm 4 phần.
Trả về JSON array gồm 4 objects, mỗi object có "title" và "content".

Cấu trúc:
1. Introduction - Cách paraphrase và nêu quan điểm cho đề này
2. Body 1 - Ý chính cần triển khai, gợi ý lập luận
3. Body 2 - Ý phụ hoặc phản biện, gợi ý lập luận
4. Conclusion - Cách kết bài phù hợp với dạng đề này

Đề bài: ${question.prompt}
Dạng đề: ${question.type}

Viết bằng tiếng Việt, giữ nguyên thuật ngữ IELTS bằng tiếng Anh (Introduction, Body, Conclusion).`;
  }
}
