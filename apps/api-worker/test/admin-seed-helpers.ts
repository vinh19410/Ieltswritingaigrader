import {
  aiUsageLogs,
  crawlRuns,
  createD1Client,
  essays,
  feedback,
  gradingResults,
  subscriptions,
  writingQuestions,
} from '@writebuddy/db-d1';

export async function seedFeedbackFixtures(dbBinding: D1Database): Promise<void> {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.insert(feedback).values([
    {
      id: 'fb_1',
      userId: 'u_1',
      type: 'bug',
      status: 'pending',
      message: 'Grading button stayed disabled after reload.',
      contextJson: JSON.stringify({ path: '/submit', allowContact: true }),
      createdAt: '2026-12-19T10:00:00.000Z',
      processedAt: null,
    },
    {
      id: 'fb_2',
      userId: 'u_2',
      type: 'improvement',
      status: 'processed',
      message: 'Add dark theme toggle on results page please.',
      contextJson: JSON.stringify({ screen: 'results', allowContact: false }),
      createdAt: '2026-12-20T01:00:00.000Z',
      processedAt: '2026-12-20T02:00:00.000Z',
    },
  ]);
}

export async function seedUsageLogFixtures(dbBinding: D1Database): Promise<void> {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.insert(aiUsageLogs).values([
    {
      id: 'log_1',
      userId: 'u_1',
      type: 'grading',
      referenceId: 'e_1',
      model: 'gpt-6-luna',
      promptTokens: 1_000_000,
      completionTokens: 500_000,
      totalTokens: 1_500_000,
      error: null,
      createdAt: '2026-12-20T01:10:00.000Z',
    },
    {
      id: 'log_2',
      userId: 'u_2',
      type: 'grading',
      referenceId: 'e_2',
      model: 'gpt-6-luna',
      promptTokens: 500_000,
      completionTokens: 500_000,
      totalTokens: 1_000_000,
      error: null,
      createdAt: '2026-12-20T02:20:00.000Z',
    },
    {
      id: 'log_3',
      userId: 'u_1',
      type: 'learning_surface',
      referenceId: 'q_1',
      model: 'deepseek-v4-flash',
      promptTokens: 1_000_000,
      completionTokens: 1_000_000,
      totalTokens: 2_000_000,
      error: null,
      createdAt: '2026-12-19T12:00:00.000Z',
    },
  ]);
}

export async function seedCohortGrades(dbBinding: D1Database): Promise<void> {
  const db = createD1Client(dbBinding, 'first-primary');
  const essayRows = [
    { id: 'e_old', userId: 'clerk_u_010', submittedAt: '2026-12-18T10:00:00.000Z' },
    { id: 'e_new', userId: 'clerk_u_010', submittedAt: '2026-12-20T01:00:00.000Z' },
    { id: 'e_499', userId: 'clerk_u_499', submittedAt: '2026-12-19T12:00:00.000Z' },
    { id: 'e_out', userId: 'clerk_outside', submittedAt: '2026-12-20T02:00:00.000Z' },
  ].map((e) => ({
    ...e,
    task: 'task2',
    type: 'opinion',
    content: 'Essay body',
    question: 'Prompt',
    wordCount: 260,
  }));
  await db.insert(essays).values(essayRows);

  const gradeRows = [
    { id: 'g_old', userId: 'clerk_u_010', essayId: 'e_old', band: 5.5, gradedAt: '2026-12-18T10:05:00.000Z' },
    { id: 'g_new', userId: 'clerk_u_010', essayId: 'e_new', band: 7.5, gradedAt: '2026-12-20T01:05:00.000Z' },
    { id: 'g_499', userId: 'clerk_u_499', essayId: 'e_499', band: 8.0, gradedAt: '2026-12-19T12:05:00.000Z' },
    { id: 'g_out', userId: 'clerk_outside', essayId: 'e_out', band: 9.0, gradedAt: '2026-12-20T02:05:00.000Z' },
  ].map((g) => ({
    id: g.id,
    userId: g.userId,
    essayId: g.essayId,
    task: 'task2',
    overallBand: g.band,
    trBand: g.band,
    ccBand: g.band,
    lrBand: g.band,
    grBand: g.band,
    errorSummaryJson: '{}',
    resultJson: '{}',
    gradedAt: g.gradedAt,
  }));
  await db.insert(gradingResults).values(gradeRows);
}

export async function seedExpiredUserWithSubmission(dbBinding: D1Database): Promise<void> {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.insert(subscriptions).values({
    id: 'sub_exp',
    userId: 'u_exp',
    tier: 'premium',
    period: 'monthly',
    status: 'active',
    startDate: '2026-10-01T00:00:00.000Z',
    endDate: '2026-11-01T00:00:00.000Z',
    autoRenew: 1,
    lastReminderSent: null,
    updatedAt: '2026-10-01T00:00:00.000Z',
  });
  await db.insert(writingQuestions).values({
    id: 'q_img_1',
    contentHash: 'hash_q_img_1',
    task: 'task1',
    type: 'bar chart',
    status: 'published',
    title: 'Chart Q',
    promptText: 'Summarize the chart.',
    sourceImageUrl: 'https://r2.writebuddy.io.vn/writing-questions/chart.png',
    tagsJson: '[]',
    createdAt: '2026-12-19T00:00:00.000Z',
    updatedAt: '2026-12-19T00:00:00.000Z',
  });
  await db.insert(essays).values({
    id: 'sub_essay_1',
    userId: 'u_exp',
    questionId: 'q_img_1',
    task: 'task1',
    type: 'bar chart',
    submittedAt: '2026-12-19T12:00:00.000Z',
    content: 'Chart essay text',
    question: 'Summarize the chart.',
    wordCount: 180,
  });
}

export async function seedFailedCrawlRun(dbBinding: D1Database): Promise<void> {
  const db = createD1Client(dbBinding, 'first-primary');
  await db.insert(crawlRuns).values({
    id: 'run_1',
    idempotencyKey: 'idem_run_1',
    status: 'failed',
    statsJson: JSON.stringify({
      source: 'youpass',
      read: 10,
      valid: 8,
      invalid: 2,
      inserted: 5,
      updated: 3,
      error: `Failed fetching https://cms.youpass.vn/secret?token=1 and mongodb+srv://user:pass@host/db ${'x'.repeat(220)}`,
    }),
    orphanCandidatesJson: JSON.stringify([{ sourceUrl: 'https://cms.youpass.vn/old' }]),
    startedAt: '2026-12-20T01:00:00.000Z',
    finishedAt: '2026-12-20T01:05:00.000Z',
  });
}
