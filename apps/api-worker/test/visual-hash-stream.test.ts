import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { MAX_VISUAL_BYTES, resolveVisualHashStream } from '../src/extraction/visual-hash-stream';

function makeStream(chunks: Uint8Array[]): ReadableStream<Uint8Array> {
  let idx = 0;
  return new ReadableStream<Uint8Array>({
    pull(controller) {
      if (idx >= chunks.length) {
        controller.close();
        return;
      }
      controller.enqueue(chunks[idx++]!);
    },
  });
}

describe('visual-hash-stream (0 base64, bounded streaming SHA-256)', () => {
  const policy = {
    defaultHosts: ['cms.youpass.vn'],
    configuredHosts: 'cdn.writebuddy.vn',
  };

  it('computes exact SHA-256 over multi-chunk stream without base64', async () => {
    const c1 = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a]);
    const c2 = new Uint8Array([0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const expectedHash = createHash('sha256').update(c1).update(c2).digest('hex');

    const result = await resolveVisualHashStream(
      'https://cms.youpass.vn/charts/bar-1.png',
      policy,
      async () =>
        new Response(makeStream([c1, c2]), {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
    );

    expect(result).toEqual({
      contentHash: expectedHash,
      url: 'https://cms.youpass.vn/charts/bar-1.png',
      contentType: 'image/png',
      byteLength: c1.byteLength + c2.byteLength,
    });
    expect('dataUrl' in (result as unknown as Record<string, unknown>)).toBe(false);
  });

  it('rejects disallowed hosts, http URLs, and private IPs before fetching', async () => {
    let called = false;
    const spyFetch = async () => {
      called = true;
      return new Response('nope', { status: 200 });
    };

    expect(await resolveVisualHashStream('https://evil.example.com/a.png', policy, spyFetch)).toBeUndefined();
    expect(await resolveVisualHashStream('http://cms.youpass.vn/a.png', policy, spyFetch)).toBeUndefined();
    expect(await resolveVisualHashStream('https://127.0.0.1/a.png', policy, spyFetch)).toBeUndefined();
    expect(called).toBe(false);
  });

  it('follows <= 3 manual redirects to allowed hosts and blocks redirects to disallowed hosts', async () => {
    const imgBytes = new Uint8Array([1, 2, 3, 4]);
    const expected = createHash('sha256').update(imgBytes).digest('hex');

    let hop = 0;
    const okRedirectFetch = async () => {
      hop += 1;
      if (hop <= 2) {
        return new Response(null, {
          status: 302,
          headers: { location: `https://cdn.writebuddy.vn/hop-${hop}.png` },
        });
      }
      return new Response(makeStream([imgBytes]), {
        status: 200,
        headers: { 'content-type': 'image/webp' },
      });
    };

    const ok = await resolveVisualHashStream('https://cms.youpass.vn/start.png', policy, okRedirectFetch);
    expect(ok?.contentHash).toBe(expected);
    expect(ok?.url).toBe('https://cms.youpass.vn/start.png');

    const evilRedirect = await resolveVisualHashStream(
      'https://cms.youpass.vn/start.png',
      policy,
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://169.254.169.254/latest/meta-data' },
        }),
    );
    expect(evilRedirect).toBeUndefined();

    // More than 3 redirects is rejected.
    const tooManyRedirects = await resolveVisualHashStream(
      'https://cms.youpass.vn/loop.png',
      policy,
      async () =>
        new Response(null, {
          status: 302,
          headers: { location: 'https://cdn.writebuddy.vn/next.png' },
        }),
    );
    expect(tooManyRedirects).toBeUndefined();
  });

  it('rejects non-image content types and aborts streams > 5 MB', async () => {
    const nonImg = await resolveVisualHashStream(
      'https://cms.youpass.vn/not-img',
      policy,
      async () =>
        new Response('<html>bad</html>', {
          status: 200,
          headers: { 'content-type': 'text/html' },
        }),
    );
    expect(nonImg).toBeUndefined();

    let cancelled = false;
    const oversizeStream = new ReadableStream<Uint8Array>({
      pull(controller) {
        controller.enqueue(new Uint8Array(1024 * 1024));
      },
      cancel() {
        cancelled = true;
      },
    });

    const tooBig = await resolveVisualHashStream(
      'https://cms.youpass.vn/huge.png',
      policy,
      async () =>
        new Response(oversizeStream, {
          status: 200,
          headers: { 'content-type': 'image/png' },
        }),
    );
    expect(tooBig).toBeUndefined();
    expect(cancelled).toBe(true);
    expect(MAX_VISUAL_BYTES).toBe(5 * 1024 * 1024);
  });
});
