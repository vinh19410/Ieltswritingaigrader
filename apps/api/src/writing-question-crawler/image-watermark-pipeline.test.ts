import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { afterEach, describe, it } from 'node:test';
import { HeadObjectCommand, PutObjectCommand } from '@aws-sdk/client-s3';
import {
  DOWNLOAD_TIMEOUT_MS,
  MAGICK_TIMEOUT_MS,
  R2_TIMEOUT_MS,
  createImagePipeline,
  resolveImagePipelineConfig,
  type ExecFileAsync,
  type ImagePipelineConfig,
} from './image-watermark-pipeline';

const VALID_ASSET_ID = '8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';
const SOURCE_URL = `https://cms.youpass.vn/assets/${VALID_ASSET_ID}`;
const EXPECTED_KEY = `writing-questions/${VALID_ASSET_ID}.webp`;

const CONFIG: ImagePipelineConfig = {
  accountId: 'acc',
  accessKeyId: 'key',
  secretAccessKey: 'secret',
  bucket: 'writebuddy-assets',
  publicUrl: 'https://cdn.example.com',
};

function jsonFetchOk(bytes = 'raw-bytes'): typeof fetch {
  return (async () => ({
    ok: true,
    status: 200,
    arrayBuffer: async () => Buffer.from(bytes),
  })) as unknown as typeof fetch;
}

// Fake `magick` invocation: real removeWatermark() writes the input to a temp
// file, execs the binary, then reads the temp output file back — the fake
// must actually write bytes to that output path to mimic what the real
// binary would produce, otherwise the readFile() after it would legitimately
// fail with ENOENT (that's the real behavior being exercised here).
function fakeExecFileAsync(onCall?: (file: string, args: string[]) => void): ExecFileAsync {
  return (async (file, args) => {
    onCall?.(file, args);
    const outPath = args[args.length - 1];
    await writeFile(outPath, Buffer.from('cleaned-bytes'));
    return { stdout: '', stderr: '' };
  }) as ExecFileAsync;
}

function failingExecFileAsync(message = 'magick timeout'): ExecFileAsync {
  return (async () => {
    throw new Error(message);
  }) as ExecFileAsync;
}

interface FakeS3Options {
  head?: () => Promise<unknown>;
  put?: () => Promise<unknown>;
}

function fakeS3Client(options: FakeS3Options = {}) {
  const calls = { head: 0, put: 0 };
  return {
    calls,
    client: {
      send: async (command: HeadObjectCommand | PutObjectCommand) => {
        if (command instanceof HeadObjectCommand) {
          calls.head += 1;
          return options.head ? options.head() : Promise.reject(new Error('NotFound'));
        }
        if (command instanceof PutObjectCommand) {
          calls.put += 1;
          return options.put ? options.put() : { ETag: '"abc"' };
        }
        throw new Error('Unexpected S3 command in test');
      },
    },
  };
}

let restoreFetch: (() => void) | undefined;

afterEach(() => {
  restoreFetch?.();
  restoreFetch = undefined;
});

describe('image pipeline timeout budgets', () => {
  // Locks the budgets that fixed residual large-asset failures on the shared
  // crawler/backfill path (see issue #157 / #156 residual report). Magick 120s
  // covers measured ~73s for a 12.6MB residual JPEG; R2 60s covers ~101MB PNG PUT.
  it('allows 60s download, 120s magick, and 60s R2', () => {
    assert.equal(DOWNLOAD_TIMEOUT_MS, 60_000);
    assert.equal(MAGICK_TIMEOUT_MS, 120_000);
    assert.equal(R2_TIMEOUT_MS, 60_000);
  });
});

describe('resolveImagePipelineConfig', () => {
  it('builds config from all 5 required env vars', () => {
    const values: Record<string, string> = {
      CLOUDFLARE_ACCOUNT_ID: 'acc',
      R2_ACCESS_KEY_ID: 'key',
      R2_SECRET_ACCESS_KEY: 'secret',
      R2_BUCKET_NAME: 'bucket',
      R2_PUBLIC_URL: 'https://cdn.example.com',
    };

    const config = resolveImagePipelineConfig((k) => values[k]);

    assert.deepEqual(config, {
      accountId: 'acc',
      accessKeyId: 'key',
      secretAccessKey: 'secret',
      bucket: 'bucket',
      publicUrl: 'https://cdn.example.com',
    });
  });

  it('throws naming every missing var when R2 config is absent (dev/CI without R2)', () => {
    assert.throws(
      () => resolveImagePipelineConfig(() => undefined),
      (error: unknown) => {
        const message = (error as Error).message;
        assert.match(message, /CLOUDFLARE_ACCOUNT_ID/);
        assert.match(message, /R2_ACCESS_KEY_ID/);
        assert.match(message, /R2_SECRET_ACCESS_KEY/);
        assert.match(message, /R2_BUCKET_NAME/);
        assert.match(message, /R2_PUBLIC_URL/);
        return true;
      },
    );
  });
});

describe('createImagePipeline().downloadImage', () => {
  it('downloads and returns the response bytes', async () => {
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, {
      fetchImpl: jsonFetchOk('hello'),
      s3Client: client,
    });

    const buffer = await pipeline.downloadImage(SOURCE_URL);
    assert.equal(buffer.toString(), 'hello');
  });

  it('retries once on failure then succeeds', async () => {
    let attempts = 0;
    const fetchImpl = (async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('network blip');
      return { ok: true, status: 200, arrayBuffer: async () => Buffer.from('ok') };
    }) as unknown as typeof fetch;
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, { fetchImpl, s3Client: client });

    const buffer = await pipeline.downloadImage(SOURCE_URL, 1);
    assert.equal(buffer.toString(), 'ok');
    assert.equal(attempts, 2);
  });

  it('throws after exhausting retries', async () => {
    const fetchImpl = (async () => {
      throw new Error('always down');
    }) as unknown as typeof fetch;
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, { fetchImpl, s3Client: client });

    await assert.rejects(() => pipeline.downloadImage(SOURCE_URL, 1), /always down/);
  });

  it('throws on a non-ok HTTP response', async () => {
    const fetchImpl = (async () => ({
      ok: false,
      status: 404,
      arrayBuffer: async () => Buffer.from(''),
    })) as unknown as typeof fetch;
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, { fetchImpl, s3Client: client });

    await assert.rejects(() => pipeline.downloadImage(SOURCE_URL, 0), /404/);
  });
});

describe('createImagePipeline().removeWatermark', () => {
  it('invokes magick via execFile (no execSync) with watermark removal before resize/strip/compression and cleans up temp files', async () => {
    const calls: string[][] = [];
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, {
      execFileAsync: fakeExecFileAsync((_file, args) => calls.push(args)),
      s3Client: client,
    });

    const output = await pipeline.removeWatermark(Buffer.from('raw'));

    assert.equal(output.toString(), 'cleaned-bytes');
    assert.equal(calls.length, 1);
    const args = calls[0];
    assert.deepEqual(args.slice(1, 7), ['-fuzz', '3%', '-fill', '#FFFBFB', '-opaque', '#F5F1F1']);
    assert.deepEqual(args.slice(7, 14), [
      '-resize',
      '2400x2400>',
      '-strip',
      '-define',
      'png:compression-level=9',
      '-define',
      'png:compression-strategy=1',
    ]);
  });

  it('runs a 2000px 256-color fallback pass when Pass 1 output exceeds 5 MiB', async () => {
    const calls: string[][] = [];
    const { client } = fakeS3Client();
    const oversized = Buffer.alloc(5 * 1024 * 1024 + 64, 1);
    const compact = Buffer.from('compact-png8');
    const execFileAsync: ExecFileAsync = async (_file, args) => {
      calls.push(args);
      const outPath = args[args.length - 1];
      await writeFile(outPath, calls.length === 1 ? oversized : compact);
      return { stdout: '', stderr: '' };
    };
    const pipeline = createImagePipeline(CONFIG, { execFileAsync, s3Client: client });

    const output = await pipeline.removeWatermark(Buffer.from('raw'));

    assert.equal(calls.length, 2);
    assert.deepEqual(calls[1].slice(1, 8), [
      '-resize',
      '2000x2000>',
      '-strip',
      '-colors',
      '256',
      '-define',
      'png:compression-level=9',
    ]);
    assert.equal(output.toString(), 'compact-png8');
  });

  it('propagates a magick failure to the caller', async () => {
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, {
      execFileAsync: failingExecFileAsync('magick timeout'),
      s3Client: client,
    });

    await assert.rejects(() => pipeline.removeWatermark(Buffer.from('raw')), /magick timeout/);
  });
});

describe('createImagePipeline().headR2 / uploadR2', () => {
  it('headR2 returns true when the object exists', async () => {
    const { client } = fakeS3Client({ head: async () => ({}) });
    const pipeline = createImagePipeline(CONFIG, { s3Client: client });

    assert.equal(await pipeline.headR2(EXPECTED_KEY), true);
  });

  it('headR2 returns false when the HEAD call rejects (e.g. 404 or transient error)', async () => {
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, { s3Client: client });

    assert.equal(await pipeline.headR2(EXPECTED_KEY), false);
  });

  it('uploadR2 returns the public URL built from the configured base + key', async () => {
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, { s3Client: client });

    const url = await pipeline.uploadR2(EXPECTED_KEY, Buffer.from('bytes'));
    assert.equal(url, `https://cdn.example.com/${EXPECTED_KEY}`);
  });

  it('uploadR2 rejects when the PUT call fails', async () => {
    const { client } = fakeS3Client({
      put: () => Promise.reject(new Error('R2 outage')),
    });
    const pipeline = createImagePipeline(CONFIG, { s3Client: client });

    await assert.rejects(() => pipeline.uploadR2(EXPECTED_KEY, Buffer.from('bytes')), /R2 outage/);
  });
});

describe('createImagePipeline().processYoupassImage', () => {
  it('returns null (not throw) when the URL is not a parseable YouPass asset URL', async () => {
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, { s3Client: client });

    const result = await pipeline.processYoupassImage('https://example.com/not-youpass.png');
    assert.equal(result, null);
  });

  it('skips download/magick/upload on a HEAD hit and reports cached:true', async () => {
    const { client, calls } = fakeS3Client({ head: async () => ({}) });
    let fetchCalled = false;
    const pipeline = createImagePipeline(CONFIG, {
      s3Client: client,
      fetchImpl: (async () => {
        fetchCalled = true;
        throw new Error('should not be called on HEAD hit');
      }) as unknown as typeof fetch,
    });

    const result = await pipeline.processYoupassImage(SOURCE_URL);

    assert.deepEqual(result, {
      assetId: VALID_ASSET_ID,
      cached: true,
      r2Url: `https://cdn.example.com/${EXPECTED_KEY}`,
    });
    assert.equal(fetchCalled, false);
    assert.equal(calls.put, 0);
  });

  it('downloads, cleans, and uploads on a HEAD miss, reporting cached:false', async () => {
    restoreFetch = undefined;
    const { client, calls } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, {
      s3Client: client,
      fetchImpl: jsonFetchOk('raw-image-bytes'),
      execFileAsync: fakeExecFileAsync(),
      optimizeToWebp: async (buf) => ({
        status: 'optimized',
        mode: 'lossless',
        originalBytes: buf.length,
        optimizedBytes: buf.length,
        savedBytes: 0,
        originalSha256: 'a',
        optimizedSha256: 'b',
        buffer: buf,
      }),
    });

    const result = await pipeline.processYoupassImage(SOURCE_URL);

    assert.deepEqual(result, {
      assetId: VALID_ASSET_ID,
      cached: false,
      r2Url: `https://cdn.example.com/${EXPECTED_KEY}`,
    });
    assert.equal(calls.head, 1);
    assert.equal(calls.put, 1);
  });

  it('returns null (not throw) when download fails', async () => {
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, {
      s3Client: client,
      fetchImpl: (async () => {
        throw new Error('network down');
      }) as unknown as typeof fetch,
      execFileAsync: fakeExecFileAsync(),
    });

    assert.equal(await pipeline.processYoupassImage(SOURCE_URL), null);
  });

  it('returns null (not throw) when magick fails', async () => {
    const { client } = fakeS3Client();
    const pipeline = createImagePipeline(CONFIG, {
      s3Client: client,
      fetchImpl: jsonFetchOk('raw-image-bytes'),
      execFileAsync: failingExecFileAsync(),
    });

    assert.equal(await pipeline.processYoupassImage(SOURCE_URL), null);
  });

  it('returns null (not throw) when upload fails', async () => {
    const { client } = fakeS3Client({ put: () => Promise.reject(new Error('R2 outage')) });
    const pipeline = createImagePipeline(CONFIG, {
      s3Client: client,
      fetchImpl: jsonFetchOk('raw-image-bytes'),
      execFileAsync: fakeExecFileAsync(),
      optimizeToWebp: async (buf) => ({
        status: 'optimized',
        mode: 'lossless',
        originalBytes: buf.length,
        optimizedBytes: buf.length,
        savedBytes: 0,
        originalSha256: 'a',
        optimizedSha256: 'b',
        buffer: buf,
      }),
    });

    assert.equal(await pipeline.processYoupassImage(SOURCE_URL), null);
  });
});
