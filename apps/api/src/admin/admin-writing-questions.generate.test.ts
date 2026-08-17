import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ConflictException } from '@nestjs/common';
import { AdminWritingQuestionsController } from './admin-writing-questions.controller';

function makeController(overrides: {
  getById?: () => Promise<{ status: string }>;
  getWritingGuide?: () => Promise<{ validity: string }>;
  getCollocations?: () => Promise<{ validity: string }>;
  generateGuide?: () => Promise<unknown>;
}) {
  return new AdminWritingQuestionsController(
    { getById: overrides.getById ?? (async () => ({ status: 'draft' })) } as never,
    {
      getWritingGuide: overrides.getWritingGuide ?? (async () => ({ validity: 'current' })),
      getCollocations: overrides.getCollocations ?? (async () => ({ validity: 'current' })),
    } as never,
    {} as never,
    { getOrGenerateGuide: overrides.generateGuide ?? (async () => ({ questionId: 'q' })) } as never,
    { getOrGenerateSuggestions: async () => ({ questionId: 'q' }) } as never,
    { generateOnDemand: async () => ({}) } as never,
  );
}

describe('AdminWritingQuestionsController generate guards', () => {
  it('rejects archived generate with 409 and never calls the generator', async () => {
    let called = false;
    const controller = makeController({
      getById: async () => ({ status: 'archived' }),
      generateGuide: async () => {
        called = true;
        return {};
      },
    });
    await assert.rejects(
      () => controller.generateWritingGuide('q1', 'admin_1'),
      (err: unknown) => err instanceof ConflictException,
    );
    assert.equal(called, false);
  });

  it('rejects essay generate when guide or collocations are not current', async () => {
    const controller = makeController({
      getWritingGuide: async () => {
        throw new Error('not found');
      },
    });
    await assert.rejects(
      () => controller.generateSampleEssay('q1', 'admin_1'),
      (err: unknown) => err instanceof ConflictException,
    );
  });
});
