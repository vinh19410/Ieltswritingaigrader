import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GUARDS_METADATA } from '@nestjs/common/constants';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { AdminWritingQuestionsController } from './admin-writing-questions.controller';

const HANDLER_NAMES = [
  'list',
  'create',
  'bulkSetStatus',
  'update',
  'setStatus',
  'archive',
  'removeWatermark',
] as const;

describe('AdminWritingQuestionsController guard wiring', () => {
  it('gates the whole controller behind AuthGuard then AdminGuard', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, AdminWritingQuestionsController) as
      | unknown[]
      | undefined;

    assert.deepEqual(guards, [AuthGuard, AdminGuard]);
  });

  it('leaves every handler without its own guard override, inheriting the class-level guards', () => {
    for (const name of HANDLER_NAMES) {
      const handler = AdminWritingQuestionsController.prototype[
        name as keyof typeof AdminWritingQuestionsController.prototype
      ];
      const handlerGuards = Reflect.getMetadata(GUARDS_METADATA, handler as object);
      assert.equal(handlerGuards, undefined, `${name} must not redefine guard metadata`);
    }
  });
});
