import 'reflect-metadata';
import assert from 'node:assert/strict';
import {
  BadRequestException,
  InternalServerErrorException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, it } from 'node:test';
import OpenAI from 'openai';
import type { LogAiUsageParams } from '../ai-usage-log/ai-usage-log.types';
import { FileExtractionService } from './file-extraction.service';

interface FakeChatCompletionResponse {
  model?: string;
  choices: Array<{ message?: { content?: string | null } }>;
  usage?: {
    prompt_tokens?: unknown;
    completion_tokens?: unknown;
    total_tokens?: unknown;
  };
}

function createMulterFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  return {
    fieldname: 'file',
    originalname: 'essay.png',
    encoding: '7bit',
    mimetype: 'image/png',
    size: 256,
    buffer: Buffer.from('fake-binary-payload'),
    destination: '',
    filename: '',
    path: '',
    stream: undefined as never,
    ...overrides,
  };
}

function createExtractionHarness(options: {
  env?: Record<string, string | undefined>;
  onCreateCompletion?: (params: unknown) => Promise<FakeChatCompletionResponse>;
} = {}) {
  const env: Record<string, string | undefined> = {
    OPENAI_API_KEY: 'test-openai-key',
    OPENAI_MODEL: '  gpt-6-luna  ',
    ...options.env,
  };
  const configStub = {
    get<T = string>(key: string): T | undefined {
      return env[key] as T | undefined;
    },
  };
  const logs: LogAiUsageParams[] = [];
  const usageLogStub = {
    logUsage(entry: LogAiUsageParams): void {
      logs.push(entry);
    },
  };

  const service = new FileExtractionService(configStub as never, usageLogStub as never);
  Reflect.set(service, 'openai', {
    chat: {
      completions: {
        create:
          options.onCreateCompletion ??
          (async () => ({
            model: 'gpt-6-luna-2026-11-01',
            choices: [{ message: { content: 'Extracted essay text.' } }],
            usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
          })),
      },
    },
  });

  return { service, logs };
}

describe('FileExtractionService AI usage logging', () => {
  it('logs image OCR token usage with canonical configured model and authenticated userId', async () => {
    const { service, logs } = createExtractionHarness({
      onCreateCompletion: async () => ({
        model: 'gpt-6-luna-2026-11-01',
        choices: [{ message: { content: '  Extracted essay body.  ' } }],
        usage: {
          prompt_tokens: 1250,
          completion_tokens: 340,
          total_tokens: 1590,
        },
      }),
    });

    const result = await service.extractText(createMulterFile({ originalname: 'scan.png' }), 'user-42');

    assert.equal(result, 'Extracted essay body.');
    assert.equal(logs.length, 1);
    const [entry] = logs;
    assert.equal(entry.userId, 'user-42');
    assert.equal(entry.type, 'extraction');
    assert.equal(entry.model, 'gpt-6-luna');
    assert.equal(entry.promptTokens, 1250);
    assert.equal(entry.completionTokens, 340);
    assert.equal(entry.totalTokens, 1590);
    assert.equal(entry.success, true);
    assert.equal(typeof entry.latencyMs, 'number');
    assert.equal(Number.isFinite(entry.latencyMs), true);
    assert.equal(entry.error, undefined);
    assert.equal(entry.failureCode, undefined);
    assert.equal(entry.referenceId, undefined);
  });

  it('logs PDF extraction usage, falls back undefined/null/blank userId to system, and coerces missing or malformed usage counters', async () => {
    let callIndex = 0;
    const { service, logs } = createExtractionHarness({
      env: { OPENAI_MODEL: undefined },
      onCreateCompletion: async () => {
        callIndex += 1;
        if (callIndex === 1) {
          return {
            choices: [{ message: { content: 'PDF essay one.' } }],
            usage: { prompt_tokens: 900, completion_tokens: 210 },
          };
        }
        if (callIndex === 2) {
          return {
            choices: [{ message: { content: 'PDF essay two.' } }],
            usage: {
              prompt_tokens: 'bad' as unknown as number,
              completion_tokens: -5,
              total_tokens: Number.NaN,
            },
          };
        }
        return {
          choices: [{ message: { content: 'PDF essay three.' } }],
          usage: undefined,
        };
      },
    });

    const pdfFile = createMulterFile({ originalname: 'essay.pdf', mimetype: 'application/pdf' });

    await service.extractText(pdfFile);
    await service.extractText(pdfFile, null);
    await service.extractText(pdfFile, '   ');

    assert.equal(logs.length, 3);
    assert.deepEqual(
      logs.map((entry) => ({
        userId: entry.userId,
        type: entry.type,
        model: entry.model,
        promptTokens: entry.promptTokens,
        completionTokens: entry.completionTokens,
        totalTokens: entry.totalTokens,
        success: entry.success,
      })),
      [
        {
          userId: 'system',
          type: 'extraction',
          model: 'gpt-6-luna',
          promptTokens: 900,
          completionTokens: 210,
          totalTokens: 1110,
          success: true,
        },
        {
          userId: 'system',
          type: 'extraction',
          model: 'gpt-6-luna',
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          success: true,
        },
        {
          userId: 'system',
          type: 'extraction',
          model: 'gpt-6-luna',
          promptTokens: 0,
          completionTokens: 0,
          totalTokens: 0,
          success: true,
        },
      ],
    );
  });

  it('logs billed tokens once with empty_response failureCode when OpenAI returns blank text and rethrows 422', async () => {
    const { service, logs } = createExtractionHarness({
      onCreateCompletion: async () => ({
        choices: [{ message: { content: '   \n\t  ' } }],
        usage: {
          prompt_tokens: 1400,
          completion_tokens: 8000,
          total_tokens: 9400,
        },
      }),
    });

    await assert.rejects(
      () => service.extractText(createMulterFile({ originalname: 'blank.jpg', mimetype: 'image/jpeg' }), 'user-99'),
      (err: unknown) =>
        err instanceof UnprocessableEntityException &&
        err.message === 'No text could be extracted',
    );

    assert.equal(logs.length, 1);
    const [entry] = logs;
    assert.equal(entry.userId, 'user-99');
    assert.equal(entry.type, 'extraction');
    assert.equal(entry.model, 'gpt-6-luna');
    assert.equal(entry.promptTokens, 1400);
    assert.equal(entry.completionTokens, 8000);
    assert.equal(entry.totalTokens, 9400);
    assert.equal(entry.success, false);
    assert.equal(entry.error, 'No text could be extracted');
    assert.equal(entry.failureCode, 'empty_response');
  });

  it('logs zero-token failure rows with sanitized diagnostics on timeout, connection, APIError, and generic proxy errors', async () => {
    const errorsToThrow: unknown[] = [
      new OpenAI.APIConnectionTimeoutError(),
      new OpenAI.APIConnectionError({ message: 'socket hang up https://secret@proxy.internal/v1' }),
      new OpenAI.APIError(
        429,
        { message: 'Rate limit echo: student essay secret', type: 'tokens', code: 'rate_limit_exceeded' },
        '429 echo body',
        new Headers(),
      ),
      new Error(
        'Failed to parse URL from https://token:secret@gateway.internal/v1 with Bearer sk-live-123 and data:image/png;base64,AAAA',
      ),
    ];
    let index = 0;
    const { service, logs } = createExtractionHarness({
      onCreateCompletion: async () => {
        const err = errorsToThrow[index++];
        throw err;
      },
    });

    const sensitiveFile = createMulterFile({ originalname: 'secret-student-name.png' });

    for (let i = 0; i < errorsToThrow.length; i++) {
      await assert.rejects(
        () => service.extractText(sensitiveFile, 'user-7'),
        InternalServerErrorException,
      );
    }

    assert.equal(logs.length, 4);

    assert.equal(logs[0].failureCode, 'timeout');
    assert.equal(logs[0].error, 'OpenAI request timed out');
    assert.equal(logs[0].totalTokens, 0);
    assert.equal(logs[0].success, false);

    assert.equal(logs[1].failureCode, 'provider');
    assert.equal(logs[1].error, 'OpenAI connection error');

    assert.equal(logs[2].failureCode, 'provider');
    assert.equal(logs[2].error, 'OpenAI APIError status=429 code=rate_limit_exceeded type=tokens');
    assert.equal(logs[2].error?.includes('student essay secret'), false);

    assert.equal(logs[3].failureCode, 'provider');
    assert.equal(logs[3].error?.includes('secret-student-name.png'), false);
    assert.equal(logs[3].error?.includes('gateway.internal'), false);
    assert.equal(logs[3].error?.includes('sk-live-123'), false);
    assert.equal(logs[3].error?.includes('base64,AAAA'), false);
  });

  it('does not log AI usage for unsupported file extensions or local DOCX extraction paths', async () => {
    const { service, logs } = createExtractionHarness();

    await assert.rejects(
      () => service.extractText(createMulterFile({ originalname: 'notes.txt', mimetype: 'text/plain' }), 'user-1'),
      BadRequestException,
    );

    const corruptDocx = createMulterFile({
      originalname: 'corrupt.docx',
      mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      buffer: Buffer.from('not-a-valid-zip'),
    });
    await assert.rejects(() => service.extractText(corruptDocx, 'user-1'), InternalServerErrorException);

    Reflect.set(service, 'extractDocx', async () => 'Docx essay text.');
    const validDocxText = await service.extractText(
      createMulterFile({
        originalname: 'essay.docx',
        mimetype: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      }),
      'user-1',
    );

    assert.equal(validDocxText, 'Docx essay text.');
    assert.equal(logs.length, 0);
  });
});
