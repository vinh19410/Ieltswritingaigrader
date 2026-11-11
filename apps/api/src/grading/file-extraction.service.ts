import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import path from 'node:path';
import mammoth from 'mammoth';
import { AiUsageLogService } from '../ai-usage-log/ai-usage-log.service';
import {
  classifyExtractionProviderFailure,
  type ExtractionTokenCounts,
  type ExtractionUsageOutcome,
  readExtractionUsageTokens,
  ZERO_EXTRACTION_TOKENS,
} from './file-extraction-usage';
import { resolveSharedOpenAiModel } from './grading-openai-runtime';

const MAX_EXTRACTED_CONTENT_CHARS = 8000;
// OPENAI_MODEL is a reasoning model (gpt-6-luna): reasoning tokens count against
// this budget on top of the transcribed essay text, so it carries headroom over 4096.
const OPENAI_EXTRACTION_MAX_COMPLETION_TOKENS = 8000;
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.heic']);
const IMAGE_MEDIA_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.heic': 'image/heic',
};

type OpenAiExtractionContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string; detail: 'high' } }
  | { type: 'file'; file: { filename: string; file_data: string } };

@Injectable()
export class FileExtractionService {
  private readonly openai: OpenAI;
  private readonly model: string;
  private readonly logger = new Logger(FileExtractionService.name);

  constructor(
    private readonly configService: ConfigService,
    private readonly aiUsageLogService: AiUsageLogService,
  ) {
    const apiKey = this.configService.get<string>('OPENAI_API_KEY');
    if (!apiKey) {
      throw new Error('OPENAI_API_KEY environment variable is required');
    }

    const baseURL = this.configService.get<string>('OPENAI_BASE_URL');
    this.model = resolveSharedOpenAiModel(this.configService);
    this.openai = new OpenAI({ apiKey, baseURL, timeout: 13_000 });
  }

  async extractText(file: Express.Multer.File, userId?: string | null): Promise<string> {
    const extension = path.extname(file.originalname).toLowerCase();
    const resolvedUserId = typeof userId === 'string' && userId.trim() ? userId.trim() : 'system';

    if (IMAGE_EXTENSIONS.has(extension)) {
      return this.extractWithOpenAi(file, this.buildImageContent(file, extension), resolvedUserId);
    }

    if (extension === '.pdf') {
      return this.extractWithOpenAi(file, this.buildPdfContent(file), resolvedUserId);
    }

    if (extension === '.docx') {
      return this.extractDocx(file);
    }

    throw new BadRequestException(`Unsupported file type: ${extension || 'unknown'}`);
  }

  private async extractWithOpenAi(
    file: Express.Multer.File,
    content: OpenAiExtractionContentPart[],
    userId: string,
  ): Promise<string> {
    const startTime = Date.now();
    let response: OpenAI.Chat.Completions.ChatCompletion;

    try {
      response = await this.openai.chat.completions.create({
        model: this.model,
        messages: [
          {
            role: 'system',
            content: 'Extract all IELTS essay text verbatim from this image or document. Output only the essay text, no commentary.',
          },
          { role: 'user', content },
        ],
        max_completion_tokens: OPENAI_EXTRACTION_MAX_COMPLETION_TOKENS,
      });
    } catch (err) {
      this.logExtraction(
        userId,
        Date.now() - startTime,
        ZERO_EXTRACTION_TOKENS,
        classifyExtractionProviderFailure(err),
      );
      this.logger.error(`OpenAI file extraction failed: ${this.describeFileForLogs(file)}`, err);
      throw new InternalServerErrorException('Failed to extract text from file');
    }

    const latencyMs = Date.now() - startTime;
    const tokens = readExtractionUsageTokens(response.usage);
    const extracted = response.choices[0]?.message?.content ?? '';

    let normalized: string;
    try {
      normalized = this.normalizeExtractedText(extracted);
    } catch (err) {
      this.logExtraction(userId, latencyMs, tokens, {
        success: false,
        error: 'No text could be extracted',
        failureCode: 'empty_response',
      });
      throw err;
    }

    this.logExtraction(userId, latencyMs, tokens, { success: true });
    return normalized;
  }

  private logExtraction(
    userId: string,
    latencyMs: number,
    tokens: ExtractionTokenCounts,
    outcome: ExtractionUsageOutcome,
  ): void {
    this.aiUsageLogService.logUsage({
      userId,
      type: 'extraction',
      model: this.model,
      latencyMs,
      ...tokens,
      ...outcome,
    });
  }

  private buildImageContent(file: Express.Multer.File, extension: string): OpenAiExtractionContentPart[] {
    const mediaType = file.mimetype.startsWith('image/')
      ? file.mimetype
      : IMAGE_MEDIA_TYPES[extension] ?? 'image/jpeg';

    return [
      { type: 'text', text: 'Extract the handwritten or typed IELTS essay text from this image.' },
      {
        type: 'image_url',
        image_url: {
          url: `data:${mediaType};base64,${file.buffer.toString('base64')}`,
          detail: 'high',
        },
      },
    ];
  }

  private buildPdfContent(file: Express.Multer.File): OpenAiExtractionContentPart[] {
    return [
      { type: 'text', text: 'Extract the IELTS essay text from this PDF.' },
      {
        type: 'file',
        file: {
          filename: 'essay.pdf',
          file_data: `data:application/pdf;base64,${file.buffer.toString('base64')}`,
        },
      },
    ];
  }

  private async extractDocx(file: Express.Multer.File): Promise<string> {
    try {
      const result = await mammoth.extractRawText({ buffer: file.buffer });
      return this.normalizeExtractedText(result.value);
    } catch (err) {
      this.logger.error(`DOCX extraction failed: ${this.describeFileForLogs(file)}`, err);
      throw new InternalServerErrorException('Failed to extract text from file');
    }
  }

  private normalizeExtractedText(content: string): string {
    const normalized = content.trim().slice(0, MAX_EXTRACTED_CONTENT_CHARS);
    if (!normalized) {
      throw new UnprocessableEntityException('No text could be extracted');
    }
    return normalized;
  }

  private describeFileForLogs(file: Express.Multer.File): string {
    return `ext=${path.extname(file.originalname).toLowerCase() || 'unknown'} mime=${file.mimetype || 'unknown'} size=${file.size}`;
  }
}

export { MAX_EXTRACTED_CONTENT_CHARS };
