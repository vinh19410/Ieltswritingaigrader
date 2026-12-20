import { env } from 'cloudflare:test';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createD1Client, writingQuestions } from '@writebuddy/db-d1';
import type { WorkerEnv } from '../src/env';
import { createApp } from '../src/index';
import {
  downloadBoundedSourceImage,
  runRemoveWatermarkEditStep,
} from '../src/services/remove-watermark-core';
import type { RemoveWatermarkWorkflowParams } from '../src/workflows/remove-watermark-workflow';
import {
  clearAdminTables,
  EDITOR_TOKEN,
  makePngBytes,
  verifyTestAdminToken,
  withAdminEnv,
} from './admin-test-helpers';

const EDITOR_AUTH = { Authorization: `Bearer ${EDITOR_TOKEN}` };
const YOUPASS_URL = 'https://cms.youpass.vn/assets/11111111-2222-3333-4444-555555555555';

describe('RemoveWatermark Hardening: Sanitized 502, SSRF, Redirects & Async Fail-Fast', () => {
  beforeEach(async () => {
    await clearAdminTables(env.DB);
  });

  it('sanitizes upstream OpenAI 401 secret leakage on real fetchImpl path and returns 502', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values({
      id: 'q_leak_1', contentHash: 'hash_q_leak_1', task: 'task1', type: 'bar chart',
      status: 'draft', title: 'Chart', promptText: 'Describe chart.',
      sourceImageUrl: YOUPASS_URL, tagsJson: '[]',
      createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
    });

    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fetchFn = async (input: RequestInfo | URL): Promise<Response> => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        if (url === YOUPASS_URL) {
          return new Response(makePngBytes(32), { status: 200, headers: { 'Content-Type': 'image/png' } });
        }
        return new Response('Incorrect API key provided: sk-proj-SECRET999', {
          status: 401,
          headers: { 'Content-Type': 'text/plain' },
        });
      };

      const adminEnv = withAdminEnv(env as WorkerEnv, { OPENAI_API_KEY: 'sk-proj-SECRET999' });
      const app = createApp({ verifyClerkToken: verifyTestAdminToken, fetchFn });

      const routeRes = await app.fetch(
        new Request('http://localhost/admin/questions/q_leak_1/remove-watermark', {
          method: 'POST', headers: EDITOR_AUTH,
        }),
        adminEnv,
      );
      expect(routeRes.status).toBe(502);
      const rawBody = await routeRes.text();
      expect(rawBody).not.toContain('sk-proj');
      expect(rawBody).not.toContain('SECRET999');
      expect(JSON.parse(rawBody)).toMatchObject({
        statusCode: 502,
        message: 'OpenAI images.edit failed (HTTP 401)',
      });

      const { DB: _db, ...openAiOnlyEnv } = adminEnv;
      await expect(
        runRemoveWatermarkEditStep(
          {
            questionId: 'q_leak_1',
            sourceUrl: YOUPASS_URL,
            r2Key: 'writing-questions/manual/q_leak_1.png',
            shouldSelfHealSource: false,
            originalImageUrl: YOUPASS_URL,
          },
          openAiOnlyEnv,
          { fetchFn },
        ),
      ).rejects.toMatchObject({ status: 502, message: 'OpenAI images.edit failed (HTTP 401)' });

      const logged = errSpy.mock.calls.flat().map(String).join(' ');
      expect(logged).not.toContain('sk-proj');
      expect(logged).not.toContain('SECRET999');
    } finally {
      errSpy.mockRestore();
    }
  });

  it('blocks SSRF hosts, >3 redirect hops, and malformed Location headers with 400', async () => {
    const { DB: _db, ...openAiOnlyEnv } = withAdminEnv(env as WorkerEnv);
    let ssrfFetchCalls = 0;
    const countFetch = async () => {
      ssrfFetchCalls += 1;
      return new Response(makePngBytes(16), { status: 200 });
    };

    for (const badUrl of [
      'https://127.0.0.1/secret.png',
      'https://169.254.169.254/latest/meta-data/',
      'https://evil.example.com/chart.png',
    ]) {
      await expect(downloadBoundedSourceImage(badUrl, openAiOnlyEnv, countFetch)).rejects.toMatchObject({ status: 400 });
    }
    expect(ssrfFetchCalls).toBe(0);

    let hopCount = 0;
    await expect(
      downloadBoundedSourceImage(YOUPASS_URL, openAiOnlyEnv, async () => {
        hopCount += 1;
        return new Response(null, {
          status: 302,
          headers: { Location: `https://cms.youpass.vn/assets/hop-${hopCount}` },
        });
      }),
    ).rejects.toMatchObject({ status: 400 });
    expect(hopCount).toBe(4);

    await expect(
      downloadBoundedSourceImage(YOUPASS_URL, openAiOnlyEnv, async () =>
        new Response(null, { status: 302, headers: { Location: 'http://[::1' } }),
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('fails fast with 400 on ?async=true for blocked hosts without creating workflow', async () => {
    const db = createD1Client(env.DB, 'first-primary');
    await db.insert(writingQuestions).values([
      {
        id: 'q_ssrf_priv', contentHash: 'hash_ssrf_priv', task: 'task1', type: 'map',
        status: 'draft', title: 'Private', promptText: 'Prompt',
        sourceImageUrl: 'https://127.0.0.1/internal.png', tagsJson: '[]',
        createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
      },
      {
        id: 'q_ssrf_host', contentHash: 'hash_ssrf_host', task: 'task1', type: 'map',
        status: 'draft', title: 'Disallowed', promptText: 'Prompt',
        sourceImageUrl: 'https://evil.example.com/chart.png', tagsJson: '[]',
        createdAt: '2026-12-20T00:00:00.000Z', updatedAt: '2026-12-20T00:00:00.000Z',
      },
    ]);

    const launched: Array<{ id: string; params: RemoveWatermarkWorkflowParams }> = [];
    const app = createApp({
      verifyClerkToken: verifyTestAdminToken,
      createRemoveWatermarkWorkflow: async (opts) => { launched.push(opts); },
    });
    const adminEnv = withAdminEnv(env as WorkerEnv);

    for (const id of ['q_ssrf_priv', 'q_ssrf_host']) {
      const res = await app.fetch(
        new Request(`http://localhost/admin/questions/${id}/remove-watermark?async=true`, {
          method: 'POST', headers: EDITOR_AUTH,
        }),
        adminEnv,
      );
      expect(res.status).toBe(400);
    }
    expect(launched).toHaveLength(0);
  });
});
