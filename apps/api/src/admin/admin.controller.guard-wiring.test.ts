import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ForbiddenException } from '@nestjs/common';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { ADMIN_ROLES_METADATA } from '../auth/require-admin-roles.decorator';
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

const ADMIN_ONLY_HANDLERS = [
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

  it('opens GET me to both admin roles via handler-level role metadata', () => {
    const handler = AdminController.prototype.me;
    const roles = Reflect.getMetadata(
      ADMIN_ROLES_METADATA,
      handler as object,
    ) as string[] | undefined;

    assert.deepEqual(roles, ['admin', 'content-editor']);
  });

  it('keeps feedback/users handlers on the admin-only default (no role metadata)', () => {
    for (const name of ADMIN_ONLY_HANDLERS) {
      const handler = AdminController.prototype[
        name as keyof typeof AdminController.prototype
      ];
      const roles = Reflect.getMetadata(ADMIN_ROLES_METADATA, handler as object);
      assert.equal(
        roles,
        undefined,
        `${name} must inherit the class-level admin-only default`,
      );
    }
  });

  it('returns the resolved admin role from the authenticated request', () => {
    const controller = new AdminController(
      {} as never,
      {} as never,
    );
    assert.deepEqual(
      controller.me({ adminRole: 'content-editor' } as never),
      { ok: true, role: 'content-editor' },
    );
    assert.deepEqual(controller.me({ adminRole: 'admin' } as never), {
      ok: true,
      role: 'admin',
    });
  });

  it('fails closed when adminRole is missing instead of defaulting to admin', () => {
    const controller = new AdminController(
      {} as never,
      {} as never,
    );
    assert.throws(
      () => controller.me({} as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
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
