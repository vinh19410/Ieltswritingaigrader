import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { AdminController } from './admin.controller';
import { FeedbackController } from '../feedback/feedback.controller';

const HANDLER_NAMES = [
  'me',
  'listFeedback',
  'setFeedbackStatus',
  'listUsers',
  'getUser',
  'listUserSubmissions',
  'getUserSubmission',
] as const;

describe('AdminController guard wiring', () => {
  it('gates the whole controller behind AuthGuard then AdminGuard', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, AdminController) as
      | unknown[]
      | undefined;

    assert.deepEqual(guards, [AuthGuard, AdminGuard]);
  });

  it('leaves every handler without its own guard override, inheriting the class-level guards', () => {
    for (const name of HANDLER_NAMES) {
      const handler = AdminController.prototype[
        name as keyof typeof AdminController.prototype
      ];
      const handlerGuards = Reflect.getMetadata(GUARDS_METADATA, handler as object);
      assert.equal(handlerGuards, undefined, `${name} must not redefine guard metadata`);
    }
  });

  it('exposes the feedback status write path as PATCH feedback/:id/status', () => {
    const handler = AdminController.prototype.setFeedbackStatus;
    const route = Reflect.getMetadata(PATH_METADATA, handler as object) as string;
    const method = Reflect.getMetadata(METHOD_METADATA, handler as object) as RequestMethod;

    assert.equal(route, 'feedback/:id/status');
    assert.equal(method, RequestMethod.PATCH);
  });

  it('keeps the user-facing FeedbackController free of any PATCH handler', () => {
    const prototype = FeedbackController.prototype as unknown as Record<string, unknown>;
    for (const name of Object.getOwnPropertyNames(prototype)) {
      if (name === 'constructor') continue;
      const method = Reflect.getMetadata(
        METHOD_METADATA,
        prototype[name] as object,
      ) as RequestMethod | undefined;
      assert.notEqual(
        method,
        RequestMethod.PATCH,
        `FeedbackController.${name} must not be a PATCH route`,
      );
    }
  });
});
