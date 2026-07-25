import 'reflect-metadata';
import assert from 'node:assert/strict';
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common';
import { describe, it } from 'node:test';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { GradingController } from './grading.controller';
import { GradingEmailRateLimitedException } from './grading-email.service';

describe('GradingController file submissions', () => {
  it('releases quota and rejects missing files', async () => {
    const context = createControllerContext();

    await assert.rejects(
      () => context.controller.submitFileGrading(undefined, validBody(), 'user-1', context.request),
      BadRequestException,
    );

    assertQuotaReleased(context);
  });

  it('releases quota and rejects files over 10 MB', async () => {
    const context = createControllerContext();

    await assert.rejects(
      () => context.controller.submitFileGrading(
        createMulterFile({ size: 10 * 1024 * 1024 + 1 }),
        validBody(),
        'user-1',
        context.request,
      ),
      PayloadTooLargeException,
    );

    assertQuotaReleased(context);
  });

  it('releases quota and rejects invalid metadata', async () => {
    const context = createControllerContext();

    await assert.rejects(
      () => context.controller.submitFileGrading(createMulterFile(), { ...validBody(), task: 'task3' }, 'user-1', context.request),
      BadRequestException,
    );

    assertQuotaReleased(context);
  });

  it('grades extracted file content through the existing grading service', async () => {
    const context = createControllerContext({ extractedText: 'Extracted essay text.' });

    const response = await context.controller.submitFileGrading(createMulterFile(), validBody(), 'user-1', context.request);

    assert.equal(response.status, 'completed');
    assert.deepEqual(context.grading.gradeEssayCalls[0], {
      request: {
        essay: {
          content: 'Extracted essay text.',
          question: 'Describe the chart in detail.',
          task: 'task1',
          type: 'bar chart',
        },
      },
      userId: 'user-1',
    });
    assert.deepEqual(context.quota.releaseSlotsCalls, []);
  });

  it('generates rewrites through the guarded rewrite service', async () => {
    const context = createControllerContext();

    const response = await context.controller.generateRewrite('submission-1', 'user-1', context.request);

    assert.deepEqual(response, { fullEssayRewrite: 'Improved essay.' });
    assert.deepEqual(context.rewrite.generateFullEssayRewriteCalls, [{
      userId: 'user-1',
      submissionId: 'submission-1',
    }]);
    assert.deepEqual(context.quota.releaseSlotsCalls, []);
  });

  it('releases rewrite quota reservations when generation fails', async () => {
    const context = createControllerContext({ rewriteError: new Error('rewrite failed') });

    await assert.rejects(
      () => context.controller.generateRewrite('submission-1', 'user-1', context.request),
      /rewrite failed/u,
    );

    assertQuotaReleased(context);
  });

  it('keeps rewrite quota consumed when provider work already started', async () => {
    const error = Object.assign(new Error('paid rewrite failed'), { providerStarted: true });
    const context = createControllerContext({ rewriteError: error });

    await assert.rejects(
      () => context.controller.generateRewrite('submission-1', 'user-1', context.request),
      /paid rewrite failed/u,
    );

    assert.deepEqual(context.quota.releaseSlotsCalls, []);
    assert.notEqual(context.request.quotaReservation, undefined);
  });
});

describe('GradingController full test submissions', () => {
  it('returns two no-response results without grading when both essays are empty', async () => {
    const context = createControllerContext();
    const body = validFullTestBody({ task1Content: '', task2Content: '' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.status, 'completed');
    if (response.status !== 'completed') assert.fail('Expected completed response');
    assertNoResponseResult(response.task1Result, body.essays.task1);
    assertNoResponseResult(response.task2Result, body.essays.task2);
    assert.deepEqual(context.grading.gradeEssayCalls, []);
  });

  it('grades only Task 2 when Task 1 is empty', async () => {
    const context = createControllerContext();
    const body = validFullTestBody({ task1Content: '', task2Content: 'Task 2 essay.' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.status, 'completed');
    if (response.status !== 'completed') assert.fail('Expected completed response');
    assertNoResponseResult(response.task1Result, body.essays.task1);
    assert.deepEqual(context.grading.gradeEssayCalls, [{
      request: { essay: body.essays.task2 },
      userId: 'user-1',
    }]);
  });

  it('grades only Task 1 when Task 2 contains whitespace', async () => {
    const context = createControllerContext();
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: '  \n\t ' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.status, 'completed');
    if (response.status !== 'completed') assert.fail('Expected completed response');
    assertNoResponseResult(response.task2Result, body.essays.task2);
    assert.deepEqual(context.grading.gradeEssayCalls, [{
      request: { essay: body.essays.task1 },
      userId: 'user-1',
    }]);
  });

  it('keeps grading both non-empty essays', async () => {
    const context = createControllerContext();
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.status, 'completed');
    assert.deepEqual(context.grading.gradeEssayCalls, [
      { request: { essay: body.essays.task1 }, userId: 'user-1' },
      { request: { essay: body.essays.task2 }, userId: 'user-1' },
    ]);
  });

  it('keeps the partial response when non-empty Task 2 grading fails', async () => {
    const context = createControllerContext({ gradingErrorTask: 'task2' });
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.deepEqual(response, {
      status: 'partial',
      task1Result: { essay: body.essays.task1 },
      task2Error: 'Task 2 grading failed. Please retry Task 2 from the results screen.',
    });
    assert.deepEqual(context.grading.gradeEssayCalls, [
      { request: { essay: body.essays.task1 }, userId: 'user-1' },
      { request: { essay: body.essays.task2 }, userId: 'user-1' },
    ]);
  });
});

describe('GradingController email-pdf endpoint', () => {
  it('rejects a missing PDF file', async () => {
    const context = createControllerContext();

    await assert.rejects(
      () => context.controller.emailGradingPdf(undefined, { submissionId: 'sub-1' }, 'user-1', createFakeResponse().response),
      BadRequestException,
    );
    assert.deepEqual(context.gradingEmail.sendGradingPdfEmailCalls, []);
  });

  it('rejects a PDF over 8 MB before delegating to the service', async () => {
    const context = createControllerContext();

    await assert.rejects(
      () => context.controller.emailGradingPdf(
        createMulterFile({ size: 8 * 1024 * 1024 + 1 }),
        { submissionId: 'sub-1' },
        'user-1',
        createFakeResponse().response,
      ),
      PayloadTooLargeException,
    );
    assert.deepEqual(context.gradingEmail.sendGradingPdfEmailCalls, []);
  });

  it('rejects a request missing submissionId', async () => {
    const context = createControllerContext();

    await assert.rejects(
      () => context.controller.emailGradingPdf(createMulterFile(), {}, 'user-1', createFakeResponse().response),
      BadRequestException,
    );
    assert.deepEqual(context.gradingEmail.sendGradingPdfEmailCalls, []);
  });

  it('delegates to GradingEmailService and returns its response on success', async () => {
    const context = createControllerContext();
    const file = createMulterFile();

    const response = await context.controller.emailGradingPdf(
      file,
      { submissionId: 'sub-1', mode: 'full-test', overallBand: '6.5' },
      'user-1',
      createFakeResponse().response,
    );

    assert.deepEqual(response, { ok: true, messageId: 'stub-message-id' });
    assert.deepEqual(context.gradingEmail.sendGradingPdfEmailCalls, [{
      userId: 'user-1',
      submissionId: 'sub-1',
      pdfBuffer: file.buffer,
      mode: 'full-test',
      overallBand: 6.5,
    }]);
  });

  it('propagates ownership/magic/verified-email/Resend failures raised by the service', async () => {
    const context = createControllerContext({ emailError: new BadRequestException('bad magic') });

    await assert.rejects(
      () => context.controller.emailGradingPdf(createMulterFile(), { submissionId: 'sub-1' }, 'user-1', createFakeResponse().response),
      BadRequestException,
    );
  });

  it('sets the Retry-After header when the service reports the daily cap reached', async () => {
    const context = createControllerContext({ emailError: new GradingEmailRateLimitedException(3600) });
    const fakeResponse = createFakeResponse();

    await assert.rejects(
      () => context.controller.emailGradingPdf(createMulterFile(), { submissionId: 'sub-1' }, 'user-1', fakeResponse.response),
      GradingEmailRateLimitedException,
    );
    assert.equal(fakeResponse.headers.get('Retry-After'), '3600');
  });
});

function createFakeResponse() {
  const headers = new Map<string, string>();
  return {
    headers,
    response: {
      setHeader: (name: string, value: string) => {
        headers.set(name, value);
      },
    } as never,
  };
}

function validBody(): Record<string, string> {
  return {
    question: 'Describe the chart in detail.',
    task: 'task1',
    type: 'bar chart',
  };
}

function assertNoResponseResult(result: unknown, essay: unknown): void {
  assert.deepEqual(result, {
    status: 'no_response',
    overallBand: 0,
    taskResponse: noResponseCriterion(),
    coherenceCohesion: noResponseCriterion(),
    lexicalResource: noResponseCriterion(),
    grammaticalRange: noResponseCriterion(),
    essay,
    errors: [],
    wordCount: 0,
  });
}

function noResponseCriterion() {
  return {
    band: 0,
    description: 'Không có bài làm.',
    strengths: [],
    weaknesses: [],
    suggestions: [],
  };
}

function validFullTestBody({
  task1Content,
  task2Content,
}: {
  task1Content: string;
  task2Content: string;
}) {
  return {
    essays: {
      task1: {
        content: task1Content,
        question: 'Describe the chart in detail.',
        task: 'task1' as const,
        type: 'bar chart' as const,
        questionId: 'question-1',
      },
      task2: {
        content: task2Content,
        question: 'Discuss both views.',
        task: 'task2' as const,
        type: 'discussion' as const,
        questionId: 'question-2',
      },
    },
  };
}

function assertQuotaReleased(context: ReturnType<typeof createControllerContext>): void {
  assert.deepEqual(context.quota.releaseSlotsCalls, [{ userId: 'user-1', cost: 1, dateKey: '2026-07-01' }]);
  assert.equal(context.request.quotaReservation, undefined);
}

function createMulterFile(overrides: Partial<Express.Multer.File> = {}): Express.Multer.File {
  return {
    buffer: Buffer.from('essay'),
    destination: '',
    encoding: '7bit',
    fieldname: 'file',
    filename: '',
    mimetype: 'image/png',
    originalname: 'essay.png',
    path: '',
    size: 5,
    stream: undefined as never,
    ...overrides,
  };
}

function createControllerContext({
  extractedText = 'Extracted text.',
  gradingErrorTask,
  rewriteError,
  emailError,
}: {
  extractedText?: string;
  gradingErrorTask?: 'task1' | 'task2';
  rewriteError?: Error;
  emailError?: Error;
} = {}) {
  const request = {
    userId: 'user-1',
    quotaReservation: { reserved: true, cost: 1, dateKey: '2026-07-01' },
  } as AuthenticatedRequest;
  const grading = {
    gradeEssayCalls: [] as Array<{ request: unknown; userId: string }>,
    async gradeEssay(requestArg: unknown, userId: string) {
      this.gradeEssayCalls.push({ request: requestArg, userId });
      const task = (requestArg as { essay: { task: 'task1' | 'task2' } }).essay.task;
      if (task === gradingErrorTask) throw new Error(`${task} grading failed`);
      return { essay: (requestArg as { essay: unknown }).essay };
    },
  };
  const quota = {
    releaseSlotsCalls: [] as Array<{ userId: string; cost: number; dateKey: string }>,
    async releaseSlots(userId: string, cost: number, dateKey: string) {
      this.releaseSlotsCalls.push({ userId, cost, dateKey });
    },
  };
  const extraction = {
    async extractText() {
      return extractedText;
    },
  };

  const rewrite = {
    generateFullEssayRewriteCalls: [] as Array<{ userId: string; submissionId: string }>,
    async generateFullEssayRewrite(userId: string, submissionId: string) {
      this.generateFullEssayRewriteCalls.push({ userId, submissionId });
      if (rewriteError) throw rewriteError;
      return { fullEssayRewrite: 'Improved essay.' };
    },
  };

  const gradingEmail = {
    sendGradingPdfEmailCalls: [] as unknown[],
    async sendGradingPdfEmail(args: unknown) {
      this.sendGradingPdfEmailCalls.push(args);
      if (emailError) throw emailError;
      return { ok: true as const, messageId: 'stub-message-id' };
    },
  };

  return {
    controller: new GradingController(
      grading as never,
      rewrite as never,
      quota as never,
      extraction as never,
      gradingEmail as never,
    ),
    extraction,
    grading,
    gradingEmail,
    quota,
    rewrite,
    request,
  };
}
