import { env } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest';
import { createD1Client, writingQuestions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import { FIXED_NOW, VALID_TASK2_GUIDE } from './fixtures';
import { dumpError } from './openai-error-dump';
import { clearPublicTables } from './test-helpers';

const API_KEY = 'secret-shared-key';
/** The token limit tells the guide request apart from the other learning content requests. */
const GUIDE_MAX_TOKENS = 12_000;

async function seedTask2Question(): Promise<void> {
  await createD1Client(env.DB, 'first-primary').insert(writingQuestions).values({
    id: 'q_key_echo',
    contentHash: 'h_key_echo',
    task: 'task2',
    type: 'agree or disagree',
    status: 'published',
    title: 'Online Education',
    promptText: 'Online learning is replacing classrooms. To what extent do you agree?',
    tagsJson: '["education"]',
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
  });
}

const rejectEchoingKey = () =>
  Response.json(
    { error: { message: `Invalid API key: ${API_KEY}` } },
    { status: 401, headers: { 'x-rejected-key': API_KEY } },
  );

function openSurface(surface: string) {
  // Secrets are often stored with a trailing newline; the provider only ever sees the trimmed key.
  const overrides = { OPENAI_API_KEY: `${API_KEY}\n`, OPENAI_BASE_URL: 'https://gateway.example/v1' };
  return createApp({ now: () => new Date(FIXED_NOW) }).request(
    `/writing-questions/q_key_echo/${surface}`,
    undefined,
    { ...env, ...overrides } as WorkerEnv,
  );
}

const dumpLogged = (log: MockInstance<typeof console.error>) => log.mock.calls.flat().map(dumpError).join('\n');

describe('learning content errors that echo the API key', () => {
  let errorLog: MockInstance<typeof console.error>;
  let warnLog: MockInstance<typeof console.warn>;

  beforeEach(async () => {
    await clearPublicTables(env.DB);
    await seedTask2Question();
    errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    warnLog = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it.each(['writing-guide', 'collocations', 'sample-essay'])('logs a failed %s without the key', async (surface) => {
    vi.stubGlobal('fetch', async () => rejectEchoingKey());

    const res = await openSurface(surface);

    expect(res.status).toBe(503);
    expect(dumpLogged(errorLog)).toContain('401 Invalid API key: [redacted]');
    expect(dumpLogged(errorLog)).not.toContain(API_KEY);
  });

  it('warns about failed collocations of a sample essay without the key', async () => {
    vi.stubGlobal('fetch', async (_input: RequestInfo | URL, init?: RequestInit) =>
      String(init?.body).includes(`:${GUIDE_MAX_TOKENS}`)
        ? Response.json({ choices: [{ message: { content: JSON.stringify(VALID_TASK2_GUIDE) } }] })
        : rejectEchoingKey(),
    );

    await openSurface('sample-essay');

    expect(dumpLogged(warnLog)).toContain('Collocation generation failed');
    expect(dumpLogged(warnLog)).toContain('401 Invalid API key: [redacted]');
    expect(dumpLogged(warnLog)).not.toContain(API_KEY);
  });
});
