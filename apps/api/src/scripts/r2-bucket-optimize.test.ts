import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  AbortMultipartUploadCommand,
  DeleteObjectsCommand,
  GetBucketLifecycleConfigurationCommand,
  GetObjectCommand,
  ListMultipartUploadsCommand,
  ListObjectsV2Command,
  PutBucketLifecycleConfigurationCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import {
  parseOptimizeCliArgs,
  runOptimizeR2Bucket,
} from './optimize-r2-bucket';
import { isPngBuffer, optimizePngBuffer } from './r2-image-optimizer';
import {
  buildRecommendedLifecycleRules,
  RECOMMENDED_ABORT_MULTIPART_RULE_ID,
  RECOMMENDED_EXPIRE_TMP_RULE_ID,
} from './r2-lifecycle-plan';
import type { MinimalR2S3Client } from './r2-storage-client';

function createUncompressedTestPng(width: number, height: number): Buffer {
  const dir = mkdtempSync(join(tmpdir(), 'wb-png-gen-'));
  try {
    const outPath = join(dir, 'sample.png');
    execFileSync('python3', [
      '-c',
      `from PIL import Image, ImageDraw; img = Image.new("RGBA", (${width}, ${height}), (255, 251, 251, 255)); d = ImageDraw.Draw(img); d.rectangle([100, 100, ${width - 100}, ${height - 100}], outline=(20, 40, 80, 255), width=8); img.save("${outPath}", format="PNG", compress_level=0)`,
    ]);
    return readFileSync(outPath);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe('buildRecommendedLifecycleRules', () => {
  it('adds both recommended rules when empty and is idempotent on re-run', () => {
    const first = buildRecommendedLifecycleRules([]);
    assert.equal(first.changed, true);
    assert.deepEqual(first.addedRuleIds, [
      RECOMMENDED_ABORT_MULTIPART_RULE_ID,
      RECOMMENDED_EXPIRE_TMP_RULE_ID,
    ]);
    assert.equal(first.finalRules.length, 2);

    const existingSummaries = first.finalRules.map((raw) => ({
      id: raw.ID,
      status: raw.Status,
      prefix: raw.Filter?.Prefix ?? '',
      expirationDays: raw.Expiration?.Days,
      abortIncompleteMultipartUploadDays: raw.AbortIncompleteMultipartUpload?.DaysAfterInitiation,
      raw,
    }));
    const second = buildRecommendedLifecycleRules(existingSummaries);
    assert.equal(second.changed, false);
    assert.deepEqual(second.addedRuleIds, []);
  });

  it('preserves unrelated custom rules', () => {
    const custom = {
      ID: 'custom-archive',
      Status: 'Enabled' as const,
      Filter: { Prefix: 'archives/' },
      Expiration: { Days: 365 },
    };
    const plan = buildRecommendedLifecycleRules([
      { id: custom.ID, status: custom.Status, prefix: 'archives/', expirationDays: 365, raw: custom },
    ]);
    assert.equal(plan.finalRules.length, 3);
    assert.equal(plan.finalRules[0].ID, 'custom-archive');
  });
});

describe('optimizePngBuffer (real Pillow encoder)', () => {
  it('shrinks an uncompressed large PNG and returns valid PNG bytes', async () => {
    const rawPng = createUncompressedTestPng(800, 600);
    const res = await optimizePngBuffer(rawPng, {
      encoder: 'pillow',
      maxDimension: 600,
      minSavingsRatio: 0.15,
    });
    assert.equal(res.status, 'optimized');
    assert.ok(res.buffer && isPngBuffer(res.buffer));
    assert.ok(res.optimizedBytes < res.originalBytes);
    assert.notEqual(res.originalSha256, res.optimizedSha256);
  });

  it('skips non-image payloads safely', async () => {
    const res = await optimizePngBuffer(Buffer.from('not-an-image'));
    assert.equal(res.status, 'skipped_unsupported');
  });

  it('auto-falls back to 2000px palette when Pass 1 stays > 5 MiB, unless disabled', async () => {
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    const hugeInput = Buffer.concat([pngMagic, Buffer.alloc(6 * 1024 * 1024, 2)]);
    const pass1Out = Buffer.concat([pngMagic, Buffer.alloc(5 * 1024 * 1024 + 512, 3)]);
    const pass2Out = Buffer.concat([pngMagic, Buffer.alloc(100 * 1024, 4)]);

    const calls: string[][] = [];
    const fakeExec = async (_file: string, args: string[]) => {
      calls.push(args);
      const outPath = args[args.length - 1];
      await writeFile(outPath, calls.length === 1 ? pass1Out : pass2Out);
      return { stdout: '', stderr: '' };
    };

    const withFallback = await optimizePngBuffer(hugeInput, {
      encoder: 'magick',
      ensureUnderVisualCap: true,
      execFileAsync: fakeExec,
    });
    assert.equal(withFallback.status, 'optimized');
    assert.equal(withFallback.strategy, 'fallback-palette-2000');
    assert.equal(calls.length, 2);
    assert.ok(calls[1].includes('-colors'));

    calls.length = 0;
    const withoutFallback = await optimizePngBuffer(hugeInput, {
      encoder: 'magick',
      ensureUnderVisualCap: false,
      minSavingsRatio: 0.01,
      execFileAsync: fakeExec,
    });
    assert.equal(withoutFallback.status, 'optimized');
    assert.equal(withoutFallback.strategy, 'lossless');
    assert.equal(calls.length, 1);
  });
});

describe('runOptimizeR2Bucket safety & apply behavior', () => {
  it('dry-run never executes any mutating S3 command', async () => {
    const mutations: string[] = [];
    const oldDate = new Date('2026-12-20T00:00:00.000Z');
    const client: MinimalR2S3Client = {
      send: async (cmd) => {
        if (cmd instanceof ListObjectsV2Command) {
          return {
            Contents: [
              { Key: 'grading-pdfs/a.pdf', Size: 1000, LastModified: oldDate },
              { Key: 'tmp/grading-uploads/u1/old.pdf', Size: 2000, LastModified: oldDate },
            ],
            IsTruncated: false,
          };
        }
        if (cmd instanceof ListMultipartUploadsCommand) {
          return {
            Uploads: [{ Key: 'tmp/up.bin', UploadId: 'up-1', Initiated: oldDate }],
            IsTruncated: false,
          };
        }
        if (cmd instanceof GetBucketLifecycleConfigurationCommand) {
          return { Rules: [] };
        }
        mutations.push((cmd as object).constructor.name);
        return {};
      },
    };

    const args = parseOptimizeCliArgs([
      '--cleanup-grading-pdfs',
      '--cleanup-stale-tmp',
      '--abort-stale-multipart',
      '--apply-lifecycle',
    ]);
    const report = await runOptimizeR2Bucket(args, {
      client,
      bucket: 'write-buddy',
      now: new Date('2026-12-27T00:00:00.000Z'),
    });

    assert.equal(report.mode, 'dry-run');
    assert.equal(report.deletedKeys.length, 2);
    assert.equal(report.abortedMultiparts.length, 1);
    assert.equal(report.lifecycleAddedRuleIds.length, 2);
    assert.equal(report.lifecycleApplied, false);
    assert.deepEqual(mutations, []);
  });

  it('fails closed when --cleanup-orphans has no referenced keys', async () => {
    const args = parseOptimizeCliArgs(['--cleanup-orphans']);
    const client: MinimalR2S3Client = { send: async () => ({}) };
    await assert.rejects(
      () => runOptimizeR2Bucket(args, { client, bucket: 'write-buddy' }),
      /fail-closed/i,
    );
  });

  it('applies chunked deletes, respects orphanMinAgeHours, and reports delete errors', async () => {
    const oldDate = new Date('2026-12-20T00:00:00.000Z');
    const freshDate = new Date('2026-12-26T23:00:00.000Z');
    const deleteBatches: number[] = [];

    const manyPdfs = Array.from({ length: 1005 }, (_, i) => ({
      Key: `grading-pdfs/f-${i}.pdf`,
      Size: 10,
      LastModified: oldDate,
    }));

    const client: MinimalR2S3Client = {
      send: async (cmd) => {
        if (cmd instanceof ListObjectsV2Command) {
          return {
            Contents: [
              ...manyPdfs,
              { Key: 'writing-questions/active.png', Size: 100, LastModified: oldDate },
              { Key: 'writing-questions/orphan-old.png', Size: 100, LastModified: oldDate },
              { Key: 'writing-questions/orphan-fresh.png', Size: 100, LastModified: freshDate },
            ],
            IsTruncated: false,
          };
        }
        if (cmd instanceof DeleteObjectsCommand) {
          const objs = cmd.input.Delete?.Objects ?? [];
          deleteBatches.push(objs.length);
          if (deleteBatches.length === 1) {
            return { Errors: [{ Key: 'grading-pdfs/f-0.pdf', Code: 'AccessDenied', Message: 'nope' }] };
          }
          return { Errors: [] };
        }
        throw new Error('unexpected');
      },
    };

    const args = parseOptimizeCliArgs(['--cleanup-grading-pdfs', '--cleanup-orphans', '--apply']);
    const report = await runOptimizeR2Bucket(args, {
      client,
      bucket: 'write-buddy',
      referencedKeys: new Set(['writing-questions/active.png']),
      now: new Date('2026-12-27T00:00:00.000Z'),
    });

    assert.deepEqual(deleteBatches, [1000, 6]);
    assert.equal(report.deleteErrors.length, 1);
    assert.equal(report.deletedKeys.includes('writing-questions/orphan-old.png'), true);
    assert.equal(report.deletedKeys.includes('writing-questions/orphan-fresh.png'), false);
    assert.equal(report.deletedKeys.includes('writing-questions/active.png'), false);
  });

  it('optimizes images in --apply mode, writes backup, preserves CacheControl, and applies lifecycle', async () => {
    const rawPng = createUncompressedTestPng(600, 400);
    const backupDir = mkdtempSync(join(tmpdir(), 'wb-r2-bak-'));
    const puts: PutObjectCommand[] = [];
    let lifecyclePut = false;

    try {
      const client: MinimalR2S3Client = {
        send: async (cmd) => {
          if (cmd instanceof ListObjectsV2Command) {
            return {
              Contents: [{ Key: 'writing-questions/q1.png', Size: rawPng.length }],
              IsTruncated: false,
            };
          }
          if (cmd instanceof GetObjectCommand) {
            return { Body: rawPng, CacheControl: 'public, max-age=86400' };
          }
          if (cmd instanceof PutObjectCommand) {
            puts.push(cmd);
            return {};
          }
          if (cmd instanceof GetBucketLifecycleConfigurationCommand) {
            return { Rules: [] };
          }
          if (cmd instanceof PutBucketLifecycleConfigurationCommand) {
            lifecyclePut = true;
            return {};
          }
          if (cmd instanceof AbortMultipartUploadCommand) {
            return {};
          }
          throw new Error('unexpected');
        },
      };

      const args = parseOptimizeCliArgs([
        '--optimize-images',
        '--min-bytes',
        '1000',
        '--encoder',
        'pillow',
        '--backup-dir',
        backupDir,
        '--apply-lifecycle',
        '--apply',
      ]);
      const report = await runOptimizeR2Bucket(args, { client, bucket: 'write-buddy' });

      assert.equal(report.errors.length, 0);
      assert.equal(report.optimizedImages.length, 1);
      assert.equal(puts.length, 1);
      assert.equal(puts[0].input.ContentType, 'image/png');
      assert.equal(puts[0].input.CacheControl, 'public, max-age=86400');
      assert.equal(existsSync(join(backupDir, 'writing-questions/q1.png')), true);
      assert.equal(lifecyclePut, true);
      assert.equal(report.lifecycleApplied, true);
    } finally {
      rmSync(backupDir, { recursive: true, force: true });
    }
  });
});
