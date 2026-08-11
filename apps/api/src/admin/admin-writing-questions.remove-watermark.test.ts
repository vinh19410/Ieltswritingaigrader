import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  BadRequestException,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import { AdminWritingQuestionsService } from './admin-writing-questions.service';
import type { ImagePipeline } from '../writing-question-crawler/image-watermark-pipeline';

// Kept in sync with the `test` script glob in apps/api/package.json
// (`src/admin/*.test.ts` — NOT `*.spec.ts`), so this suite actually runs
// under `pnpm --filter @writebuddy/api test`.

const R2_PUBLIC_URL = 'https://r2.example.com';
const YOUPASS_ASSET_ID = '8be0211a-4cea-4b3a-9c1a-2f6f7a9d4b21';
const YOUPASS_URL = `https://cms.youpass.vn/assets/${YOUPASS_ASSET_ID}`;

interface FakeDoc {
  _id: ObjectId;
  [key: string]: unknown;
}

/** Every method throws unless overridden — proves an unexpected pipeline step never runs. */
function fakePipeline(overrides: Partial<ImagePipeline> = {}): ImagePipeline {
  const unimplemented = (name: string) => async () => {
    throw new Error(`${name} should not be called in this scenario`);
  };
  return {
    downloadImage: unimplemented('downloadImage'),
    headR2: unimplemented('headR2'),
    removeWatermark: unimplemented('removeWatermark'),
    uploadR2: unimplemented('uploadR2'),
    processYoupassImage: unimplemented('processYoupassImage'),
    ...overrides,
  };
}

interface FakeUpdate {
  filter: Record<string, unknown>;
  update: { $set: Record<string, unknown> };
}

/** Single-doc fake collection: only the operations `removeWatermark()` calls (findOne + updateOne). */
function createFakeDb(seed: FakeDoc | null) {
  const doc: FakeDoc | null = seed ? { ...seed } : null;
  const updates: FakeUpdate[] = [];
  const db = {
    collection: () => ({
      async findOne(filter: Record<string, unknown>) {
        if (!doc) return null;
        const id = filter._id as ObjectId;
        return id.equals(doc._id) ? { ...doc } : null;
      },
      async updateOne(filter: Record<string, unknown>, update: { $set: Record<string, unknown> }) {
        updates.push({ filter, update });
        if (doc && (filter._id as ObjectId).equals(doc._id)) {
          Object.assign(doc, update.$set);
        }
        return { matchedCount: doc ? 1 : 0 };
      },
    }),
  };
  return { db, updates };
}

function makeService(
  seed: FakeDoc | null,
  pipeline: ImagePipeline,
  removeWatermarkFn: (buf: Buffer) => Promise<Buffer> = async (buf) => buf,
) {
  const { db, updates } = createFakeDb(seed);
  // Third arg injects GPT remover mock so tests never hit OpenAI or magick.
  const service = new AdminWritingQuestionsService(
    db as never,
    () => pipeline,
    removeWatermarkFn,
  );
  return { service, updates };
}

function baseDoc(overrides: Record<string, unknown> = {}): FakeDoc {
  const now = new Date('2026-01-01T00:00:00.000Z');
  return {
    _id: new ObjectId(),
    task: 'task1',
    type: 'bar chart',
    title: 'Cinema visitors',
    prompt: 'The chart shows the number of visitors to a local cinema.',
    tags: [],
    status: 'draft',
    contentHash: 'hash-1',
    createdAt: now,
    updatedAt: now,
    ...overrides,
  };
}

describe('AdminWritingQuestionsService.removeWatermark', () => {
  const originalR2PublicUrl = process.env.R2_PUBLIC_URL;

  beforeEach(() => {
    process.env.R2_PUBLIC_URL = R2_PUBLIC_URL;
  });

  afterEach(() => {
    if (originalR2PublicUrl === undefined) delete process.env.R2_PUBLIC_URL;
    else process.env.R2_PUBLIC_URL = originalR2PublicUrl;
  });

  it('reuses the existing R2 key when imageUrl is already an R2 URL, keeps imageUrl identical, and does not self-heal sourceImageUrl', async () => {
    const doc = baseDoc({
      imageUrl: `${R2_PUBLIC_URL}/writing-questions/abc.png`,
      sourceImageUrl: YOUPASS_URL,
    });
    let uploadedKey: string | undefined;
    let gptCalledWith: Buffer | undefined;
    const pipeline = fakePipeline({
      downloadImage: async () => Buffer.from('original'),
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/writing-questions/abc.png`;
      },
    });
    const { service, updates } = makeService(doc, pipeline, async (buf) => {
      gptCalledWith = buf;
      return Buffer.from('cleaned');
    });

    const result = await service.removeWatermark(String(doc._id));

    assert.equal(uploadedKey, 'writing-questions/abc.png');
    assert.equal(result.imageUrl, doc.imageUrl);
    assert.equal(updates.length, 1);
    assert.equal('sourceImageUrl' in updates[0].update.$set, false);
    // contentHash is anchored to sourceImageUrl ?? imageUrl (create-writing-question-content-hash.ts);
    // neither value changes here, so the endpoint must not recompute it.
    assert.equal('contentHash' in updates[0].update.$set, false);
    assert.deepEqual(gptCalledWith, Buffer.from('original'));
  });

  it('routes non-R2 YouPass imageUrl to the assetId key and self-heals sourceImageUrl', async () => {
    const doc = baseDoc({ imageUrl: YOUPASS_URL });
    let uploadedKey: string | undefined;
    const pipeline = fakePipeline({
      downloadImage: async () => Buffer.from('original'),
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/writing-questions/${YOUPASS_ASSET_ID}.png`;
      },
    });
    const { service, updates } = makeService(doc, pipeline);

    const result = await service.removeWatermark(String(doc._id));

    assert.equal(uploadedKey, `writing-questions/${YOUPASS_ASSET_ID}.png`);
    assert.equal(result.imageUrl, `${R2_PUBLIC_URL}/writing-questions/${YOUPASS_ASSET_ID}.png`);
    assert.equal(updates[0].update.$set.sourceImageUrl, YOUPASS_URL);
    // The hash anchor is `sourceImageUrl ?? imageUrl`; self-healing sourceImageUrl to the
    // old imageUrl keeps that anchor's *value* identical, so no recompute is needed.
    assert.equal('contentHash' in updates[0].update.$set, false);
  });

  it('falls back to the manual/{id} key for a non-YouPass, non-R2 imageUrl and self-heals sourceImageUrl', async () => {
    const doc = baseDoc({ imageUrl: 'https://example.com/foo.png' });
    let uploadedKey: string | undefined;
    const pipeline = fakePipeline({
      downloadImage: async () => Buffer.from('original'),
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/writing-questions/manual/${String(doc._id)}.png`;
      },
    });
    const { service, updates } = makeService(doc, pipeline);

    const result = await service.removeWatermark(String(doc._id));

    assert.equal(uploadedKey, `writing-questions/manual/${String(doc._id)}.png`);
    assert.equal(result.imageUrl, `${R2_PUBLIC_URL}/writing-questions/manual/${String(doc._id)}.png`);
    assert.equal(updates[0].update.$set.sourceImageUrl, 'https://example.com/foo.png');
    assert.equal('contentHash' in updates[0].update.$set, false);
  });

  it('strips a trailing slash on R2_PUBLIC_URL before matching/stripping the reused key', async () => {
    process.env.R2_PUBLIC_URL = `${R2_PUBLIC_URL}/`;
    const doc = baseDoc({ imageUrl: `${R2_PUBLIC_URL}/writing-questions/abc.png` });
    let uploadedKey: string | undefined;
    const pipeline = fakePipeline({
      downloadImage: async () => Buffer.from('original'),
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/writing-questions/abc.png`;
      },
    });
    const { service } = makeService(doc, pipeline);

    await service.removeWatermark(String(doc._id));

    assert.equal(uploadedKey, 'writing-questions/abc.png');
  });

  it('throws NotFoundException and never calls updateOne when the doc does not exist', async () => {
    const pipeline = fakePipeline();
    const { service, updates } = makeService(null, pipeline);

    await assert.rejects(
      () => service.removeWatermark(new ObjectId().toHexString()),
      (err: unknown) => err instanceof NotFoundException,
    );
    assert.equal(updates.length, 0);
  });

  it('throws BadRequestException and never calls updateOne when imageUrl and sourceImageUrl are both empty', async () => {
    const doc = baseDoc();
    const pipeline = fakePipeline();
    const { service, updates } = makeService(doc, pipeline);

    await assert.rejects(
      () => service.removeWatermark(String(doc._id)),
      (err: unknown) => err instanceof BadRequestException,
    );
    assert.equal(updates.length, 0);
  });

  it('throws BadRequestException and never calls updateOne for a non-http(s) source URL', async () => {
    const doc = baseDoc({ imageUrl: 'ftp://foo/bar.png' });
    const pipeline = fakePipeline();
    const { service, updates } = makeService(doc, pipeline);

    await assert.rejects(
      () => service.removeWatermark(String(doc._id)),
      (err: unknown) => err instanceof BadRequestException,
    );
    assert.equal(updates.length, 0);
  });

  it('throws InternalServerErrorException and never calls updateOne when download fails', async () => {
    const doc = baseDoc({ imageUrl: 'https://example.com/foo.png' });
    const pipeline = fakePipeline({
      downloadImage: async () => {
        throw new Error('network unreachable');
      },
    });
    const { service, updates } = makeService(doc, pipeline);

    await assert.rejects(
      () => service.removeWatermark(String(doc._id)),
      (err: unknown) =>
        err instanceof InternalServerErrorException &&
        err.message.includes('Xử lý ảnh thất bại') &&
        err.message.includes('network unreachable'),
    );
    assert.equal(updates.length, 0);
  });

  it('throws InternalServerErrorException and never calls updateOne when GPT watermark removal fails', async () => {
    const doc = baseDoc({ imageUrl: 'https://example.com/foo.png' });
    const pipeline = fakePipeline({
      downloadImage: async () => Buffer.from('original'),
    });
    const { service, updates } = makeService(doc, pipeline, async () => {
      throw new Error('OpenAI images.edit timeout');
    });

    await assert.rejects(
      () => service.removeWatermark(String(doc._id)),
      (err: unknown) =>
        err instanceof InternalServerErrorException &&
        err.message.includes('Xử lý ảnh thất bại') &&
        err.message.includes('OpenAI images.edit timeout'),
    );
    assert.equal(updates.length, 0);
  });

  it('does not call pipeline.removeWatermark (magick) on the admin path', async () => {
    const doc = baseDoc({ imageUrl: 'https://example.com/foo.png' });
    let magickCalled = false;
    const pipeline = fakePipeline({
      downloadImage: async () => Buffer.from('original'),
      removeWatermark: async (buf) => {
        magickCalled = true;
        return buf;
      },
      uploadR2: async () => `${R2_PUBLIC_URL}/writing-questions/manual/${String(doc._id)}.png`,
    });
    const { service } = makeService(doc, pipeline, async (buf) => Buffer.from(`gpt-${buf.toString()}`));

    await service.removeWatermark(String(doc._id));
    assert.equal(magickCalled, false);
  });

  it('throws InternalServerErrorException and never calls updateOne when the R2 upload fails', async () => {
    const doc = baseDoc({ imageUrl: 'https://example.com/foo.png' });
    const pipeline = fakePipeline({
      downloadImage: async () => Buffer.from('original'),
      uploadR2: async () => {
        throw new Error('R2 bucket unreachable');
      },
    });
    const { service, updates } = makeService(doc, pipeline);

    await assert.rejects(
      () => service.removeWatermark(String(doc._id)),
      (err: unknown) =>
        err instanceof InternalServerErrorException &&
        err.message.includes('Xử lý ảnh thất bại') &&
        err.message.includes('R2 bucket unreachable'),
    );
    assert.equal(updates.length, 0);
  });
});
