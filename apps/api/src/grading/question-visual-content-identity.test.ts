import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { resolveQuestionVisualContentIdentity } from './question-visual-content-identity';

const POLICY = { defaultHosts: ['cms.youpass.vn'] };

describe('resolveQuestionVisualContentIdentity', () => {
  it('binds identity to bytes so the same URL changes when visual content changes', async () => {
    const imageUrl = 'https://cms.youpass.vn/assets/chart.png';
    const first = await resolveQuestionVisualContentIdentity(
      imageUrl,
      POLICY,
      async () => imageResponse('chart revision one') as never,
    );
    const second = await resolveQuestionVisualContentIdentity(
      imageUrl,
      POLICY,
      async () => imageResponse('chart revision two') as never,
    );

    assert.equal(first?.url, imageUrl);
    assert.match(first?.dataUrl ?? '', /^data:image\/png;base64,/u);
    assert.notEqual(first?.contentHash, second?.contentHash);
  });

  it('keeps canonical URL identity stable across signed redirects with the same bytes', async () => {
    const imageUrl = 'https://cms.youpass.vn/assets/chart.png';
    const resolveWithRedirect = (token: string) => resolveQuestionVisualContentIdentity(
      imageUrl,
      POLICY,
      async (request) => String(request) === imageUrl
        ? new Response(null, {
          status: 302,
          headers: { location: `https://cms.youpass.vn/signed/chart.png?token=${token}` },
        }) as never
        : imageResponse('same chart bytes') as never,
    );

    const first = await resolveWithRedirect('one');
    const second = await resolveWithRedirect('two');

    assert.equal(first?.url, imageUrl);
    assert.equal(second?.url, imageUrl);
    assert.equal(first?.contentHash, second?.contentHash);
    assert.equal(first?.dataUrl, second?.dataUrl);
  });

  it('rejects redirects outside the configured visual hosts', async () => {
    const result = await resolveQuestionVisualContentIdentity(
      'https://cms.youpass.vn/assets/chart.png',
      POLICY,
      async () => new Response(null, {
        status: 302,
        headers: { location: 'https://127.0.0.1/private.png' },
      }) as never,
    );

    assert.equal(result, undefined);
  });

  it('rejects non-image and oversized visual responses', async () => {
    const nonImage = await resolveQuestionVisualContentIdentity(
      'https://cms.youpass.vn/assets/chart.png',
      POLICY,
      async () => new Response('not an image', {
        headers: { 'content-type': 'text/html' },
      }) as never,
    );
    const oversized = await resolveQuestionVisualContentIdentity(
      'https://cms.youpass.vn/assets/chart.png',
      POLICY,
      async () => new Response('x', {
        headers: {
          'content-length': String(5 * 1024 * 1024 + 1),
          'content-type': 'image/png',
        },
      }) as never,
    );

    assert.equal(nonImage, undefined);
    assert.equal(oversized, undefined);
  });

  it('cancels non-success response bodies instead of leaving streams open', async () => {
    let cancelled = false;
    const body = new ReadableStream({
      cancel() {
        cancelled = true;
      },
    });

    const result = await resolveQuestionVisualContentIdentity(
      'https://cms.youpass.vn/assets/chart.png',
      POLICY,
      async () => new Response(body, {
        status: 500,
        headers: { 'content-type': 'image/png' },
      }) as never,
    );

    assert.equal(result, undefined);
    assert.equal(cancelled, true);
  });
});

function imageResponse(content: string): Response {
  return new Response(content, { headers: { 'content-type': 'image/png' } });
}
