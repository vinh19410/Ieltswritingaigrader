import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import {
  GetBucketLifecycleConfigurationCommand,
  ListMultipartUploadsCommand,
  ListObjectsV2Command,
} from '@aws-sdk/client-s3';
import { parseAuditCliArgs, runAuditR2Bucket } from './audit-r2-bucket';
import {
  analyzeR2Bucket,
  formatAuditReportMarkdown,
  MAX_VISUAL_BYTES,
} from './r2-bucket-audit-analyzer';
import {
  DEFAULT_R2_BUCKET,
  getBucketLifecycleRules,
  listAllR2Objects,
  listIncompleteMultipartUploads,
  loadReferencedKeysFromFile,
  normalizeReferencedKey,
  parseCliFlags,
  resolveR2Config,
  type MinimalR2S3Client,
} from './r2-storage-client';

describe('r2-storage-client helpers', () => {
  it('resolves config with default bucket write-buddy and R2_ACCOUNT_ID fallback', () => {
    const cfg = resolveR2Config({
      R2_ACCOUNT_ID: 'acc-123',
      R2_ACCESS_KEY_ID: 'key-id',
      R2_SECRET_ACCESS_KEY: 'secret-key',
    });
    assert.deepEqual(cfg, {
      accountId: 'acc-123',
      accessKeyId: 'key-id',
      secretAccessKey: 'secret-key',
      bucket: DEFAULT_R2_BUCKET,
    });

    const overridden = resolveR2Config(
      {
        CLOUDFLARE_ACCOUNT_ID: 'acc-456',
        R2_ACCESS_KEY_ID: 'key-id',
        R2_SECRET_ACCESS_KEY: 'secret-key',
        R2_BUCKET_NAME: 'from-env',
      },
      'explicit-bucket',
    );
    assert.equal(overridden.bucket, 'explicit-bucket');
  });

  it('throws listing all missing R2 env vars without leaking values', () => {
    assert.throws(
      () => resolveR2Config({ R2_ACCESS_KEY_ID: 'my-secret-id' }),
      (err: unknown) => {
        const msg = (err as Error).message;
        assert.match(msg, /CLOUDFLARE_ACCOUNT_ID/);
        assert.match(msg, /R2_SECRET_ACCESS_KEY/);
        assert.doesNotMatch(msg, /my-secret-id/);
        return true;
      },
    );
  });

  it('parses CLI flags and ignores stray pnpm "--" separator', () => {
    const parsed = parseCliFlags([
      '--',
      '--bucket',
      'write-buddy',
      '--top=10',
      '--check-mongo',
    ]);
    assert.equal(parsed.flags.bucket, 'write-buddy');
    assert.equal(parsed.flags.top, '10');
    assert.equal(parsed.flags['check-mongo'], true);
    assert.deepEqual(parsed.positional, []);
  });

  it('normalizes raw keys and full URLs and loads text, JSON array, and D1 JSON files', () => {
    assert.equal(
      normalizeReferencedKey('https://cms.writebuddy.io.vn/writing-questions/a%201.png'),
      'writing-questions/a 1.png',
    );
    assert.equal(normalizeReferencedKey('/avatars/u1/pic.webp'), 'avatars/u1/pic.webp');

    const dir = mkdtempSync(join(tmpdir(), 'wb-r2-refs-'));
    try {
      const txtPath = join(dir, 'refs.txt');
      writeFileSync(
        txtPath,
        '# comment\n\nwriting-questions/a.png\nhttps://cms.writebuddy.io.vn/writing-questions/b.png\n',
      );
      assert.deepEqual(
        [...loadReferencedKeysFromFile(txtPath)].sort(),
        ['writing-questions/a.png', 'writing-questions/b.png'],
      );

      const d1Path = join(dir, 'd1.json');
      writeFileSync(
        d1Path,
        JSON.stringify([
          {
            results: [
              { source_image_url: 'https://cms.writebuddy.io.vn/writing-questions/c.png' },
              { image: 'https://cms.writebuddy.io.vn/avatars/u1/a.png' },
            ],
          },
        ]),
      );
      assert.deepEqual(
        [...loadReferencedKeysFromFile(d1Path)].sort(),
        ['avatars/u1/a.png', 'writing-questions/c.png'],
      );
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('r2-storage-client S3 pagination & capability fallbacks', () => {
  it('paginates ListObjectsV2 and strips ETag quotes', async () => {
    let page = 0;
    const client: MinimalR2S3Client = {
      send: async (cmd) => {
        assert.ok(cmd instanceof ListObjectsV2Command);
        page += 1;
        if (page === 1) {
          return {
            Contents: [{ Key: 'writing-questions/1.png', Size: 100, ETag: '"aaa"' }],
            IsTruncated: true,
            NextContinuationToken: 'tok-2',
          };
        }
        return {
          Contents: [{ Key: 'writing-questions/2.png', Size: 200, ETag: '"bbb"' }],
          IsTruncated: false,
        };
      },
    };

    const items = await listAllR2Objects(client, 'write-buddy');
    assert.equal(items.length, 2);
    assert.equal(items[0].etag, 'aaa');
    assert.equal(items[1].size, 200);
  });

  it('handles AccessDenied on multipart uploads and NoSuchLifecycleConfiguration on lifecycle', async () => {
    const client: MinimalR2S3Client = {
      send: async (cmd) => {
        if (cmd instanceof ListMultipartUploadsCommand) {
          const err = Object.assign(new Error('denied'), {
            name: 'AccessDenied',
            $metadata: { httpStatusCode: 403 },
          });
          throw err;
        }
        if (cmd instanceof GetBucketLifecycleConfigurationCommand) {
          const err = Object.assign(new Error('none'), {
            name: 'NoSuchLifecycleConfiguration',
            $metadata: { httpStatusCode: 404 },
          });
          throw err;
        }
        throw new Error('unexpected command');
      },
    };

    const mp = await listIncompleteMultipartUploads(client, 'write-buddy');
    assert.equal(mp.supported, false);

    const lc = await getBucketLifecycleRules(client, 'write-buddy');
    assert.equal(lc.supported, true);
    if (lc.supported) assert.deepEqual(lc.items, []);
  });
});

describe('analyzeR2Bucket & audit-r2-bucket', () => {
  it('computes prefix/extension/size stats, >5MiB visuals, duplicates (skipping multipart), and orphans', async () => {
    const now = new Date('2026-12-27T12:00:00.000Z');
    const oldDate = new Date('2026-12-25T12:00:00.000Z');
    const freshDate = new Date('2026-12-27T11:00:00.000Z');

    const report = analyzeR2Bucket({
      bucket: 'write-buddy',
      scannedAt: now,
      objects: [
        {
          key: 'writing-questions/huge.png',
          size: MAX_VISUAL_BYTES + 1024,
          lastModified: oldDate,
          etag: 'multi-4',
        },
        {
          key: 'writing-questions/huge-copy.png',
          size: MAX_VISUAL_BYTES + 1024,
          lastModified: oldDate,
          etag: 'multi-4',
        },
        {
          key: 'writing-questions/3808439c-7357-4d92-aeba-ea81938633c7.png',
          size: 700_000,
          lastModified: oldDate,
          etag: 'singlehash',
        },
        {
          key: 'writing-questions/6a16a00148e1713b2ca3793e.png',
          size: 700_000,
          lastModified: oldDate,
          etag: 'singlehash',
        },
        {
          key: 'writing-questions/manual/tmp-abandoned.png',
          size: 50_000,
          lastModified: oldDate,
          etag: 'tmp1',
        },
        {
          key: 'grading-pdfs/old.pdf',
          size: 200_000,
          lastModified: oldDate,
          etag: 'pdf1',
        },
        {
          key: 'tmp/grading-uploads/u1/stale.pdf',
          size: 300_000,
          lastModified: oldDate,
          etag: 'st1',
        },
        {
          key: 'tmp/grading-uploads/u1/fresh.pdf',
          size: 300_000,
          lastModified: freshDate,
          etag: 'fr1',
        },
      ],
      multipartUploads: { supported: true, items: [] },
      lifecycleRules: { supported: true, items: [] },
      referencedKeys: new Set([
        'writing-questions/huge.png',
        'writing-questions/3808439c-7357-4d92-aeba-ea81938633c7.png',
      ]),
      referenceSourceLabel: 'test-db',
    });

    assert.equal(report.totalObjects, 8);
    assert.equal(report.oversizedVisuals.length, 2);
    assert.equal(
      report.writingQuestionsKeyTypes.find((k) => k.kind === 'assetUuid')?.count,
      1,
    );
    assert.equal(
      report.writingQuestionsKeyTypes.find((k) => k.kind === 'legacyObjectId')?.count,
      1,
    );
    assert.equal(
      report.writingQuestionsKeyTypes.find((k) => k.kind === 'manualTmp')?.count,
      1,
    );
    assert.equal(report.duplicateGroups.length, 1);
    assert.equal(report.duplicateGroups[0].etag, 'singlehash');
    assert.equal(report.totalDuplicateWastedBytes, 700_000);
    assert.equal(report.cleanupCandidates.gradingPdfs.count, 1);
    assert.equal(report.cleanupCandidates.staleGradingUploads.count, 1);
    assert.equal(report.cleanupCandidates.staleManualTmp.count, 1);
    assert.equal(report.cleanupCandidates.orphanedWritingQuestions?.count, 3);
    assert.equal(report.lifecycleAssessment?.hasAbortIncompleteMultipartRule, false);
    assert.equal(report.lifecycleAssessment?.hasExpireTmpGradingUploadsRule, false);

    const md = formatAuditReportMarkdown(report);
    assert.match(md, /write-buddy/);
    assert.match(md, /legacyObjectId/);
    assert.match(md, /visualContentHash/);
    assert.match(md, /writing-questions\/huge\.png/);

    const cliArgs = parseAuditCliArgs(['--', '--bucket', 'write-buddy', '--top', '5']);
    const fakeClient: MinimalR2S3Client = {
      send: async (cmd) => {
        if (cmd instanceof ListObjectsV2Command) return { Contents: [], IsTruncated: false };
        if (cmd instanceof ListMultipartUploadsCommand) return { Uploads: [], IsTruncated: false };
        if (cmd instanceof GetBucketLifecycleConfigurationCommand) return { Rules: [] };
        throw new Error('unexpected');
      },
    };
    const res = await runAuditR2Bucket(cliArgs, { client: fakeClient, bucket: 'write-buddy', now });
    assert.equal(res.report.totalObjects, 0);
  });
});
