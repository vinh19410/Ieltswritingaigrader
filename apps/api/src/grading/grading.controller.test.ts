import 'reflect-metadata';
import assert from 'node:assert/strict';
import {
  BadRequestException,
  PayloadTooLargeException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { describe, it } from 'node:test';
import type { AuthenticatedRequest } from '../auth/authenticated-request.interface';
import { GradingController } from './grading.controller';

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
    const file = createMulterFile();

    const response = await context.controller.submitFileGrading(file, validBody(), 'user-1', context.request);

    assert.equal(response.status, 'completed');
    assert.deepEqual(context.extraction.extractTextCalls, [{ file, userId: 'user-1' }]);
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

  it('releases quota and forwards userId when file extraction rejects', async () => {
    const context = createControllerContext();
    Reflect.set(context.extraction, 'extractText', async (file: Express.Multer.File, userId?: string) => {
      context.extraction.extractTextCalls.push({ file, userId });
      throw new UnprocessableEntityException('No text could be extracted');
    });

    await assert.rejects(
      () => context.controller.submitFileGrading(createMulterFile(), validBody(), 'user-1', context.request),
      UnprocessableEntityException,
    );

    assert.deepEqual(context.extraction.extractTextCalls[0].userId, 'user-1');
    assert.equal(context.quota.releaseSlotsCalls.length, 1);
  });

  it('auto-sends the report after a single file grade produced a submission', async () => {
    const context = createControllerContext({ withSubmissionIds: true });

    await context.controller.submitFileGrading(createMulterFile(), validBody(), 'user-1', context.request);

    assert.equal(context.gradingEmail.autoSendAfterGradeCalls.length, 1);
    const call = context.gradingEmail.autoSendAfterGradeCalls[0];
    assert.equal(call.mode, 'single');
    assert.equal(call.sendKey, 'submission-task1');
    assert.equal(call.deepLinkSubmissionId, 'submission-task1');
    assert.equal(call.overallBand, 6.5);
  });

  it('does not auto-send when the grade produced no submission id', async () => {
    const context = createControllerContext();

    await context.controller.submitFileGrading(createMulterFile(), validBody(), 'user-1', context.request);

    assert.deepEqual(context.gradingEmail.autoSendAfterGradeCalls, []);
  });

  it('generates rewrites through the rewrite service without touching quota', async () => {
    const context = createControllerContext();

    const response = await context.controller.generateRewrite('submission-1', 'user-1');

    assert.deepEqual(response, { fullEssayRewrite: 'Improved essay.' });
    assert.deepEqual(context.rewrite.generateFullEssayRewriteCalls, [{
      userId: 'user-1',
      submissionId: 'submission-1',
    }]);
    assert.deepEqual(context.quota.releaseSlotsCalls, []);
  });

  it('propagates rewrite errors without touching quota', async () => {
    const context = createControllerContext({ rewriteError: new Error('rewrite failed') });

    await assert.rejects(
      () => context.controller.generateRewrite('submission-1', 'user-1'),
      /rewrite failed/u,
    );

    assert.deepEqual(context.quota.releaseSlotsCalls, []);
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
    assert.deepEqual(context.quota.releaseSlotsCalls, []);
  });

  it('starts both gradeEssay calls before either finishes and stays under sequential wall-clock', async () => {
    const context = createControllerContext({
      gradeDelaysMs: { task1: 80, task2: 80 },
    });
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    const started = Date.now();
    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);
    const elapsed = Date.now() - started;

    assert.equal(response.status, 'completed');
    assert.equal(context.grading.maxInFlight, 2);
    assert.ok(elapsed < 140, `expected parallel elapsed < 140ms, got ${elapsed}ms`);
  });

  it('throws the Task 1 error without double-refunding when Task 2 already committed', async () => {
    const context = createControllerContext({ gradingErrorTask: 'task1' });
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    await assert.rejects(
      () => context.controller.submitFullTestGrading(body, 'user-1', context.request),
      { message: 'task1 grading failed' },
    );

    assert.deepEqual(context.fullTestSessions.createCalls, []);
    assert.equal(context.quota.releaseSlotsCalls.length, 1);
    assert.equal(context.quota.releaseSlotsCalls[0]?.cost, 0);
    assert.equal(context.request.quotaReservation, undefined);
  });
});

describe('GradingController full test session persistence', () => {
  it('records one session pairing both graded submissions and auto-sends the report once', async () => {
    const context = createControllerContext({ withSubmissionIds: true });
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.fullTestSessionId, 'stub-full-test-session-id');
    assert.deepEqual(context.fullTestSessions.createCalls, [
      {
        userId: 'user-1',
        task1SubmissionId: 'submission-task1',
        task2SubmissionId: 'submission-task2',
      },
    ]);
    assert.equal(context.gradingEmail.autoSendAfterGradeCalls.length, 1);
    const call = context.gradingEmail.autoSendAfterGradeCalls[0];
    assert.equal(call.mode, 'full-test');
    assert.equal(call.sendKey, 'stub-full-test-session-id');
    assert.equal(call.deepLinkSubmissionId, 'submission-task1');
  });

  it('emails a Full Test overall that counts a no-response task as band 0, matching the results view', async () => {
    const context = createControllerContext({ withSubmissionIds: true });
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: '' });

    await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(context.gradingEmail.autoSendAfterGradeCalls.length, 1);
    const call = context.gradingEmail.autoSendAfterGradeCalls[0];
    // fullTestOverallBand(6.5, 0) with Task 2 weighted double: round((6.5 + 0)/3) => 2.
    assert.equal(call.overallBand, 2);
  });

  it('omits the emailed overall for a partial Full Test where a task never graded', async () => {
    const context = createControllerContext({ withSubmissionIds: true, gradingErrorTask: 'task2' });
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(context.gradingEmail.autoSendAfterGradeCalls.length, 1);
    assert.equal(context.gradingEmail.autoSendAfterGradeCalls[0].overallBand, undefined);
  });

  it('records a session for a partial grading so Task 1 stays linkable', async () => {
    const context = createControllerContext({ withSubmissionIds: true, gradingErrorTask: 'task2' });
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.status, 'partial');
    assert.equal(response.fullTestSessionId, 'stub-full-test-session-id');
    assert.deepEqual(context.fullTestSessions.createCalls, [
      { userId: 'user-1', task1SubmissionId: 'submission-task1', task2SubmissionId: null },
    ]);
  });

  it('omits the session id and skips auto-send when no task produced a submission', async () => {
    const context = createControllerContext({ withSubmissionIds: true });
    const body = validFullTestBody({ task1Content: '', task2Content: '' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.fullTestSessionId, undefined);
    assert.deepEqual(context.gradingEmail.autoSendAfterGradeCalls, []);
  });

  it('still returns the grading when persisting the session fails', async () => {
    const context = createControllerContext({ withSubmissionIds: true });
    context.fullTestSessions.create = async () => {
      throw new Error('mongo unavailable');
    };
    const body = validFullTestBody({ task1Content: 'Task 1 essay.', task2Content: 'Task 2 essay.' });

    const response = await context.controller.submitFullTestGrading(body, 'user-1', context.request);

    assert.equal(response.status, 'completed');
    assert.equal(response.fullTestSessionId, undefined);
  });
});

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
  withSubmissionIds = false,
  gradeDelaysMs = {},
}: {
  extractedText?: string;
  gradingErrorTask?: 'task1' | 'task2';
  rewriteError?: Error;
  withSubmissionIds?: boolean;
  gradeDelaysMs?: { task1?: number; task2?: number };
} = {}) {
  const request = {
    userId: 'user-1',
    quotaReservation: { reserved: true, cost: 1, dateKey: '2026-07-01' },
  } as AuthenticatedRequest;
  const gradedCriterion = (band: number) => ({ band });
  const grading = {
    gradeEssayCalls: [] as Array<{ request: unknown; userId: string }>,
    inFlight: 0,
    maxInFlight: 0,
    async gradeEssay(requestArg: unknown, userId: string) {
      this.gradeEssayCalls.push({ request: requestArg, userId });
      const task = (requestArg as { essay: { task: 'task1' | 'task2' } }).essay.task;
      this.inFlight += 1;
      this.maxInFlight = Math.max(this.maxInFlight, this.inFlight);
      try {
        const delayMs = gradeDelaysMs[task];
        // Real delay: assignment requires wall-clock overlap (80+80 < 140). Fake timers cannot prove Promise.all concurrency.
        if (delayMs) {
          await new Promise<void>((resolve) => {
            setTimeout(resolve, delayMs);
          });
        }
        if (task === gradingErrorTask) throw new Error(`${task} grading failed`);
        return {
          essay: (requestArg as { essay: unknown }).essay,
          ...(withSubmissionIds && {
            submissionId: `submission-${task}`,
            overallBand: 6.5,
            taskResponse: gradedCriterion(6.5),
            coherenceCohesion: gradedCriterion(6),
            lexicalResource: gradedCriterion(7),
            grammaticalRange: gradedCriterion(6.5),
          }),
        };
      } finally {
        this.inFlight -= 1;
      }
    },
  };
  const quota = {
    releaseSlotsCalls: [] as Array<{ userId: string; cost: number; dateKey: string }>,
    async releaseSlots(userId: string, cost: number, dateKey: string) {
      this.releaseSlotsCalls.push({ userId, cost, dateKey });
    },
  };
  const extraction = {
    extractTextCalls: [] as Array<{ file: Express.Multer.File; userId: string | undefined }>,
    async extractText(file: Express.Multer.File, userId?: string) {
      this.extractTextCalls.push({ file, userId });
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
    autoSendAfterGradeCalls: [] as Array<{
      userId: string;
      sendKey: string;
      deepLinkSubmissionId: string;
      mode: 'single' | 'full-test';
      overallBand?: number;
      breakdown?: unknown;
    }>,
    async autoSendAfterGrade(input: {
      userId: string;
      sendKey: string;
      deepLinkSubmissionId: string;
      mode: 'single' | 'full-test';
      overallBand?: number;
      breakdown?: unknown;
    }) {
      this.autoSendAfterGradeCalls.push(input);
    },
  };

  const fullTestSessions = {
    createCalls: [] as Array<{
      userId: string;
      task1SubmissionId?: string | null;
      task2SubmissionId?: string | null;
    }>,
    async create(input: {
      userId: string;
      task1SubmissionId?: string | null;
      task2SubmissionId?: string | null;
    }) {
      this.createCalls.push(input);
      if (!input.task1SubmissionId && !input.task2SubmissionId) return null;
      return 'stub-full-test-session-id';
    },
  };

  return {
    controller: new GradingController(
      grading as never,
      rewrite as never,
      quota as never,
      extraction as never,
      gradingEmail as never,
      fullTestSessions as never,
    ),
    extraction,
    fullTestSessions,
    grading,
    gradingEmail,
    quota,
    rewrite,
    request,
  };
}
