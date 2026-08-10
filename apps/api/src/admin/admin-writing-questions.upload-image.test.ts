import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import {
  BadRequestException,
  InternalServerErrorException,
} from '@nestjs/common';
import { ObjectId } from 'mongodb';
import {
  adminWritingQuestionUpdateSchema,
} from '@writebuddy/contracts';
import { AdminWritingQuestionsService } from './admin-writing-questions.service';
import type { ImagePipeline } from '../writing-question-crawler/image-watermark-pipeline';

const R2_PUBLIC_URL = 'https://r2.example.com';

/** Every method throws unless overridden — proves unexpected pipeline steps never run. */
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

function makeService(pipeline: ImagePipeline) {
  // uploadImage never touches Mongo; collection is unused for these cases.
  const db = {
    collection: () => ({
      async findOne() {
        throw new Error('findOne should not be called by uploadImage');
      },
    }),
  };
  return new AdminWritingQuestionsService(db as never, () => pipeline);
}

function pngFile(size = 12): { buffer: Buffer; mimetype: string; size: number } {
  return {
    buffer: Buffer.alloc(size, 1),
    mimetype: 'image/png',
    size,
  };
}

describe('AdminWritingQuestionsService.uploadImage', () => {
  const originalR2PublicUrl = process.env.R2_PUBLIC_URL;

  beforeEach(() => {
    process.env.R2_PUBLIC_URL = R2_PUBLIC_URL;
  });

  afterEach(() => {
    if (originalR2PublicUrl === undefined) delete process.env.R2_PUBLIC_URL;
    else process.env.R2_PUBLIC_URL = originalR2PublicUrl;
  });

  it('reuses sanitized R2 writing-questions key (branch 1)', async () => {
    const calls: Array<{ key: string; contentType?: string }> = [];
    const pipeline = fakePipeline({
      uploadR2: async (key, _buf, contentType) => {
        calls.push({ key, contentType });
        return `${R2_PUBLIC_URL}/${key}`;
      },
    });
    const service = makeService(pipeline);

    const result = await service.uploadImage({
      file: pngFile(),
      existingImageUrl: `${R2_PUBLIC_URL}/writing-questions/abc.png`,
      questionId: String(new ObjectId()),
    });

    assert.equal(result.imageUrl, `${R2_PUBLIC_URL}/writing-questions/abc.png`);
    assert.deepEqual(calls, [{ key: 'writing-questions/abc.png', contentType: 'image/png' }]);
  });

  it('uses manual/{questionId}.{ext} when existing URL is not R2 (branch 2)', async () => {
    const questionId = String(new ObjectId());
    let uploadedKey = '';
    const pipeline = fakePipeline({
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/${key}`;
      },
    });
    const service = makeService(pipeline);

    const result = await service.uploadImage({
      file: { buffer: Buffer.from('x'), mimetype: 'image/jpeg', size: 1 },
      existingImageUrl: 'https://cms.youpass.vn/assets/abc',
      questionId,
    });

    assert.equal(uploadedKey, `writing-questions/manual/${questionId}.jpg`);
    assert.equal(result.imageUrl, `${R2_PUBLIC_URL}/writing-questions/manual/${questionId}.jpg`);
  });

  it('uses tmp-uuid key in create mode (branch 3)', async () => {
    let uploadedKey = '';
    const pipeline = fakePipeline({
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/${key}`;
      },
    });
    const service = makeService(pipeline);

    await service.uploadImage({
      file: { buffer: Buffer.from('x'), mimetype: 'image/webp', size: 1 },
    });

    assert.match(
      uploadedKey,
      /^writing-questions\/manual\/tmp-[0-9a-f-]{36}\.webp$/,
    );
  });

  it('rejects non-whitelist mime without calling uploadR2', async () => {
    let called = false;
    const pipeline = fakePipeline({
      uploadR2: async () => {
        called = true;
        return 'https://x';
      },
    });
    const service = makeService(pipeline);

    await assert.rejects(
      () =>
        service.uploadImage({
          file: { buffer: Buffer.from('x'), mimetype: 'image/gif', size: 1 },
        }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        assert.match(String((err as BadRequestException).message), /Định dạng file không hỗ trợ/);
        return true;
      },
    );
    assert.equal(called, false);
  });

  it('wraps uploadR2 failure as InternalServerErrorException', async () => {
    const pipeline = fakePipeline({
      uploadR2: async () => {
        throw new Error('R2 down');
      },
    });
    const service = makeService(pipeline);

    await assert.rejects(
      () => service.uploadImage({ file: pngFile() }),
      (err: unknown) => {
        assert.ok(err instanceof InternalServerErrorException);
        assert.match(String((err as InternalServerErrorException).message), /Upload ảnh thất bại/);
        assert.match(String((err as InternalServerErrorException).message), /R2 down/);
        return true;
      },
    );
  });

  it('rejects invalid questionId with 400 and does not fall through to tmp', async () => {
    let called = false;
    const pipeline = fakePipeline({
      uploadR2: async () => {
        called = true;
        return 'https://x';
      },
    });
    const service = makeService(pipeline);

    await assert.rejects(
      () =>
        service.uploadImage({
          file: pngFile(),
          questionId: 'not-a-valid-object-id',
        }),
      (err: unknown) => {
        assert.ok(err instanceof BadRequestException);
        assert.match(String((err as BadRequestException).message), /questionId không hợp lệ/);
        return true;
      },
    );
    assert.equal(called, false);
  });

  it('falls back from reuse-key when key contains query string', async () => {
    const questionId = String(new ObjectId());
    let uploadedKey = '';
    const pipeline = fakePipeline({
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/${key}`;
      },
    });
    const service = makeService(pipeline);

    await service.uploadImage({
      file: pngFile(),
      existingImageUrl: `${R2_PUBLIC_URL}/writing-questions/abc.png?v=123`,
      questionId,
    });

    assert.equal(uploadedKey, `writing-questions/manual/${questionId}.png`);
  });

  it('falls back from reuse-key when prefix is outside writing-questions/', async () => {
    const questionId = String(new ObjectId());
    let uploadedKey = '';
    const pipeline = fakePipeline({
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/${key}`;
      },
    });
    const service = makeService(pipeline);

    await service.uploadImage({
      file: pngFile(),
      existingImageUrl: `${R2_PUBLIC_URL}/admin-secrets/config`,
      questionId,
    });

    assert.equal(uploadedKey, `writing-questions/manual/${questionId}.png`);
  });

  it('falls back from reuse-key when key after strip is empty', async () => {
    let uploadedKey = '';
    const pipeline = fakePipeline({
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/${key}`;
      },
    });
    const service = makeService(pipeline);

    // URL equals prefix + "/" only → empty key after strip
    await service.uploadImage({
      file: pngFile(),
      existingImageUrl: `${R2_PUBLIC_URL}/`,
    });

    assert.match(uploadedKey, /^writing-questions\/manual\/tmp-[0-9a-f-]{36}\.png$/);
  });

  it('strips trailing slash on R2_PUBLIC_URL for reuse-key match', async () => {
    process.env.R2_PUBLIC_URL = `${R2_PUBLIC_URL}/`;
    let uploadedKey = '';
    const pipeline = fakePipeline({
      uploadR2: async (key) => {
        uploadedKey = key;
        return `${R2_PUBLIC_URL}/${key}`;
      },
    });
    const service = makeService(pipeline);

    await service.uploadImage({
      file: pngFile(),
      existingImageUrl: `${R2_PUBLIC_URL}/writing-questions/keep.png`,
    });

    assert.equal(uploadedKey, 'writing-questions/keep.png');
  });
});

describe('adminWritingQuestionUpdateSchema sourceImageUrl', () => {
  it('accepts sourceImageUrl: null for clear-after-manual-upload', () => {
    const parsed = adminWritingQuestionUpdateSchema.safeParse({ sourceImageUrl: null });
    assert.equal(parsed.success, true);
    if (parsed.success) {
      assert.equal(parsed.data.sourceImageUrl, null);
    }
  });

  it('rejects arbitrary sourceImageUrl strings (clear-only contract)', () => {
    const parsed = adminWritingQuestionUpdateSchema.safeParse({
      sourceImageUrl: 'https://evil.example/image.png',
    });
    assert.equal(parsed.success, false);
  });
});

describe('AdminWritingQuestionsService.update sourceImageUrl clear', () => {
  it('$unsets sourceImageUrl when body sends null', async () => {
    const id = new ObjectId();
    const now = new Date('2026-01-01T00:00:00.000Z');
    const doc: Record<string, unknown> = {
      _id: id,
      task: 'task1',
      type: 'bar chart',
      title: 'T',
      prompt: 'P',
      imageUrl: `${R2_PUBLIC_URL}/writing-questions/a.png`,
      sourceImageUrl: 'https://cms.youpass.vn/assets/abc',
      tags: [],
      status: 'draft',
      contentHash: 'hash-1',
      createdAt: now,
      updatedAt: now,
    };
    let lastUpdate: Record<string, unknown> | null = null;
    const db = {
      collection: () => ({
        async findOne() {
          return { ...doc };
        },
        async findOneAndUpdate(
          _filter: unknown,
          update: { $set?: Record<string, unknown>; $unset?: Record<string, string> },
        ) {
          lastUpdate = update as Record<string, unknown>;
          if (update.$set) Object.assign(doc, update.$set);
          if (update.$unset) {
            for (const key of Object.keys(update.$unset)) delete doc[key];
          }
          return { ...doc };
        },
      }),
    };
    const service = new AdminWritingQuestionsService(db as never, () => fakePipeline());
    await service.update(String(id), { sourceImageUrl: null });
    assert.ok(lastUpdate);
    assert.deepEqual((lastUpdate as { $unset?: Record<string, string> }).$unset, {
      sourceImageUrl: '',
    });
    assert.equal(doc.sourceImageUrl, undefined);
  });
});
