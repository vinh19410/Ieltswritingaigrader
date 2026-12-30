import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { describe, it } from 'node:test';
import {
  GetObjectCommand,
  HeadObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import {
  formatUnknownError,
  generateD1MigrationSql,
  parseMigrateTask1WebpArgs,
  runUploadTask1Webp,
  toWebpKey,
  type D1QuestionImageRow,
} from './migrate-r2-task1-webp';
import {
  IMMUTABLE_CACHE_CONTROL,
  optimizeToWebpBuffer,
  type ExecFileAsync,
} from './r2-image-optimizer';
import type { MinimalR2S3Client } from './r2-storage-client';

const FAKE_PNG = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(1024, 1),
]);

function makeFakeWebp(size: number): Buffer {
  const buf = Buffer.alloc(Math.max(12, size), 7);
  buf.write('RIFF', 0, 'ascii');
  buf.write('WEBP', 8, 'ascii');
  return buf;
}

describe('optimizeToWebpBuffer', () => {
  it('prefers lossless WebP when <= 400 KiB', async () => {
    const fakeExec: ExecFileAsync = async (file, args) => {
      if (file === 'cwebp' && args[0] === '-version') return { stdout: '1.4.0', stderr: '' };
      if (file === 'magick') {
        await writeFile(args[args.length - 1], FAKE_PNG);
        return { stdout: '', stderr: '' };
      }
      if (file === 'cwebp') {
        const outPath = args[args.indexOf('-o') + 1];
        const isLossless = args.includes('-lossless');
        await writeFile(outPath, makeFakeWebp(isLossless ? 50_000 : 30_000));
        return { stdout: '', stderr: '' };
      }
      throw new Error(`Unexpected command: ${file}`);
    };

    const result = await optimizeToWebpBuffer(FAKE_PNG, { execFileAsync: fakeExec });
    assert.equal(result.status, 'optimized');
    assert.equal(result.mode, 'lossless');
    assert.equal(result.optimizedBytes, 50_000);
  });

  it('picks sharp lossy WebP when lossless is much larger than 400 KiB', async () => {
    const fakeExec: ExecFileAsync = async (file, args) => {
      if (file === 'cwebp' && args[0] === '-version') return { stdout: '1.4.0', stderr: '' };
      if (file === 'magick') {
        await writeFile(args[args.length - 1], FAKE_PNG);
        return { stdout: '', stderr: '' };
      }
      if (file === 'cwebp') {
        const outPath = args[args.indexOf('-o') + 1];
        const isLossless = args.includes('-lossless');
        await writeFile(outPath, makeFakeWebp(isLossless ? 900_000 : 220_000));
        return { stdout: '', stderr: '' };
      }
      throw new Error(`Unexpected command: ${file}`);
    };

    const result = await optimizeToWebpBuffer(FAKE_PNG, { execFileAsync: fakeExec });
    assert.equal(result.status, 'optimized');
    assert.equal(result.mode, 'lossy');
    assert.equal(result.optimizedBytes, 220_000);
  });

  it('skips unsupported non-image buffers', async () => {
    const result = await optimizeToWebpBuffer(Buffer.from('not-an-image'));
    assert.equal(result.status, 'skipped_unsupported');
  });
});

describe('runUploadTask1Webp', () => {
  it('uploads parallel .webp with immutable CacheControl and skips existing keys', async () => {
    const puts: Array<{ Key?: string; ContentType?: string; CacheControl?: string }> = [];
    const client: MinimalR2S3Client = {
      async send(command) {
        if (command instanceof ListObjectsV2Command) {
          return {
            Contents: [
              { Key: 'writing-questions/q1.png', Size: 2048 },
              { Key: 'writing-questions/q2.jpg', Size: 1024 },
            ],
            IsTruncated: false,
          };
        }
        if (command instanceof HeadObjectCommand) {
          if (command.input.Key === 'writing-questions/q2.webp') {
            return { ContentLength: 512 };
          }
          throw Object.assign(new Error('NotFound'), { $metadata: { httpStatusCode: 404 } });
        }
        if (command instanceof GetObjectCommand) {
          return { Body: FAKE_PNG };
        }
        if (command instanceof PutObjectCommand) {
          puts.push({
            Key: command.input.Key,
            ContentType: command.input.ContentType,
            CacheControl: command.input.CacheControl,
          });
          return {};
        }
        throw new Error('Unexpected S3 command');
      },
    };

    const fakeExec: ExecFileAsync = async (file, args) => {
      if (file === 'cwebp' && args[0] === '-version') return { stdout: '1.4.0', stderr: '' };
      if (file === 'magick') {
        await writeFile(args[args.length - 1], FAKE_PNG);
        return { stdout: '', stderr: '' };
      }
      if (file === 'cwebp') {
        const outPath = args[args.indexOf('-o') + 1];
        await writeFile(outPath, makeFakeWebp(400));
        return { stdout: '', stderr: '' };
      }
      throw new Error(`Unexpected command: ${file}`);
    };

    const rows: D1QuestionImageRow[] = [
      { id: '1', task: 'task1', source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/q1.png', meta_json: null },
      { id: '2', task: 'task1', source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/q2.jpg', meta_json: null },
      { id: '3', task: 'task2', source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/t2.png', meta_json: null },
    ];

    const args = parseMigrateTask1WebpArgs(['--upload-webp', '--apply', '--concurrency', '1']);
    const manifest = await runUploadTask1Webp(args, rows, {
      client,
      bucket: 'write-buddy',
      execFileAsync: fakeExec,
    });

    assert.equal(manifest.errors.length, 0);
    assert.equal(manifest.entries.length, 2);
    assert.deepEqual(puts, [
      {
        Key: 'writing-questions/q1.webp',
        ContentType: 'image/webp',
        CacheControl: IMMUTABLE_CACHE_CONTROL,
      },
    ]);
    assert.equal(toWebpKey('writing-questions/q2.jpg'), 'writing-questions/q2.webp');
  });

  it('formats AggregateError with empty message and retries transient S3 errors', async () => {
    const agg = new AggregateError([Object.assign(new Error(''), { code: 'EHOSTUNREACH' })], '');
    assert.match(formatUnknownError(agg), /EHOSTUNREACH/);

    let getAttempts = 0;
    const client: MinimalR2S3Client = {
      async send(command) {
        if (command instanceof ListObjectsV2Command) {
          return { Contents: [{ Key: 'writing-questions/q1.png', Size: 2048 }], IsTruncated: false };
        }
        if (command instanceof HeadObjectCommand) {
          throw Object.assign(new Error('NotFound'), { $metadata: { httpStatusCode: 404 } });
        }
        if (command instanceof GetObjectCommand) {
          getAttempts += 1;
          if (getAttempts === 1) throw agg;
          return { Body: FAKE_PNG };
        }
        if (command instanceof PutObjectCommand) return {};
        throw new Error('Unexpected S3 command');
      },
    };
    const fakeExec: ExecFileAsync = async (file, args) => {
      if (file === 'cwebp' && args[0] === '-version') return { stdout: '1.4.0', stderr: '' };
      if (file === 'magick') {
        await writeFile(args[args.length - 1], FAKE_PNG);
        return { stdout: '', stderr: '' };
      }
      if (file === 'cwebp') {
        await writeFile(args[args.indexOf('-o') + 1], makeFakeWebp(400));
        return { stdout: '', stderr: '' };
      }
      throw new Error(`Unexpected command: ${file}`);
    };

    const args = parseMigrateTask1WebpArgs(['--upload-webp', '--apply', '--concurrency', '1']);
    const manifest = await runUploadTask1Webp(
      args,
      [{ id: '1', task: 'task1', source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/q1.png', meta_json: null }],
      { client, bucket: 'write-buddy', execFileAsync: fakeExec, retryBaseDelayMs: 0 },
    );

    assert.equal(getAttempts, 2);
    assert.equal(manifest.errors.length, 0);
    assert.equal(manifest.entries.length, 1);
  });
});

describe('generateD1MigrationSql', () => {
  it('clears Task 2 URLs, updates Task 1 to .webp preserving meta.sourceImageUrl, clears inventory, and omits BEGIN TRANSACTION', () => {
    const rows: D1QuestionImageRow[] = [
      {
        id: 't2-1',
        task: 'task2',
        source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/t2.png',
        meta_json: JSON.stringify({
          sourceName: 'youpass',
          imageUrl: 'https://cms.writebuddy.io.vn/writing-questions/t2.png',
          sourceImageUrl: 'https://cms.youpass.vn/assets/t2',
        }),
      },
      {
        id: 't1-1',
        task: 'task1',
        source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/q1.png',
        meta_json: JSON.stringify({
          sourceName: 'youpass',
          imageUrl: 'https://cms.writebuddy.io.vn/writing-questions/q1.png',
          sourceImageUrl: 'https://cms.youpass.vn/assets/q1',
        }),
        visual_inventory_json: '{"version":"v1"}',
      },
    ];

    const result = generateD1MigrationSql(
      rows,
      [
        {
          oldKey: 'writing-questions/q1.png',
          newKey: 'writing-questions/q1.webp',
          oldUrl: 'https://cms.writebuddy.io.vn/writing-questions/q1.png',
          newUrl: 'https://cms.writebuddy.io.vn/writing-questions/q1.webp',
          oldBytes: 1000,
          newBytes: 200,
          mode: 'lossless',
        },
      ],
      { publicUrl: 'https://cms.writebuddy.io.vn', now: new Date('2026-12-30T02:00:00.000Z') },
    );

    assert.equal(result.task2Cleared, 1);
    assert.equal(result.task1Migrated, 1);
    assert.equal(result.task1InventoriesCleared, 1);
    assert.ok(!result.sql.includes('BEGIN TRANSACTION'));
    assert.ok(result.sql.includes("SET source_image_url = NULL, meta_json = '{\"sourceName\":\"youpass\"}'"));
    assert.ok(result.sql.includes("source_image_url = 'https://cms.writebuddy.io.vn/writing-questions/q1.webp'"));
    assert.ok(result.sql.includes('"sourceImageUrl":"https://cms.youpass.vn/assets/q1"'));
    assert.ok(result.sql.includes('visual_inventory_json = NULL'));
    assert.ok(result.sql.includes("updated_at = '2026-12-30T02:00:00.000Z'"));
  });

  it('fails loud when a Task 1 non-webp URL is missing from manifest', () => {
    assert.throws(
      () =>
        generateD1MigrationSql(
          [
            {
              id: 't1-missing',
              task: 'task1',
              source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/missing.png',
              meta_json: null,
            },
          ],
          [],
          { publicUrl: 'https://cms.writebuddy.io.vn' },
        ),
      /missing from manifest/,
    );
  });
});
