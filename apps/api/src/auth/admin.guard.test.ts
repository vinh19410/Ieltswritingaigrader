import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import 'reflect-metadata';
import { ADMIN_ROLES_METADATA } from './require-admin-roles.decorator';
import { AdminGuard } from './admin.guard';

function mockConfig(env: {
  adminUserIds?: string;
  contentEditorUserIds?: string;
}) {
  return {
    get(key: string) {
      if (key === 'ADMIN_USER_IDS') return env.adminUserIds;
      if (key === 'CONTENT_EDITOR_USER_IDS') return env.contentEditorUserIds;
      return undefined;
    },
  };
}

function mockContext(userId?: string) {
  const request: Record<string, unknown> =
    userId === undefined ? {} : { userId };
  // Stable references: the guard must see the same handler/class instances
  // the test decorated with metadata.
  const handler = () => {};
  const controllerClass = class TestController {};
  return {
    request,
    switchToHttp() {
      return { getRequest: () => request };
    },
    getHandler() {
      return handler;
    },
    getClass() {
      return controllerClass;
    },
  };
}

describe('AdminGuard', () => {
  it('allows allowlisted admin userId', () => {
    const guard = new AdminGuard(
      mockConfig({ adminUserIds: 'user_admin,user_other' }) as never,
      new Reflector(),
    );
    const ctx = mockContext('user_admin');
    assert.equal(guard.canActivate(ctx as never), true);
    assert.equal(ctx.request.adminRole, 'admin');
  });

  it('denies non-member userId with ForbiddenException', () => {
    const guard = new AdminGuard(
      mockConfig({ adminUserIds: 'user_admin' }) as never,
      new Reflector(),
    );
    assert.throws(
      () => guard.canActivate(mockContext('user_student') as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('denies everyone when both allowlists are empty (fail-closed)', () => {
    const guard = new AdminGuard(
      mockConfig({ adminUserIds: '', contentEditorUserIds: '' }) as never,
      new Reflector(),
    );
    assert.throws(
      () => guard.canActivate(mockContext('user_admin') as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('denies when allowlists are missing (fail-closed)', () => {
    const guard = new AdminGuard(mockConfig({}) as never, new Reflector());
    assert.throws(
      () => guard.canActivate(mockContext('user_admin') as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('denies when userId is missing after AuthGuard', () => {
    const guard = new AdminGuard(
      mockConfig({ adminUserIds: 'user_admin' }) as never,
      new Reflector(),
    );
    assert.throws(
      () => guard.canActivate(mockContext(undefined) as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('resolves content-editor role and attaches it to the request', () => {
    const guard = new AdminGuard(
      mockConfig({
        adminUserIds: 'user_admin',
        contentEditorUserIds: 'user_editor',
      }) as never,
      new Reflector(),
    );
    const ctx = mockContext('user_editor');
    Reflect.defineMetadata(
      ADMIN_ROLES_METADATA,
      ['admin', 'content-editor'],
      ctx.getHandler(),
    );
    assert.equal(guard.canActivate(ctx as never), true);
    assert.equal(ctx.request.adminRole, 'content-editor');
  });

  it('denies content-editor when handler metadata restricts roles to admin', () => {
    const guard = new AdminGuard(
      mockConfig({
        adminUserIds: 'user_admin',
        contentEditorUserIds: 'user_editor',
      }) as never,
      new Reflector(),
    );
    const ctx = mockContext('user_editor');
    Reflect.defineMetadata(ADMIN_ROLES_METADATA, ['admin'], ctx.getHandler());
    assert.throws(
      () => guard.canActivate(ctx as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('denies content-editor when no metadata is declared (default admin-only)', () => {
    const guard = new AdminGuard(
      mockConfig({
        adminUserIds: 'user_admin',
        contentEditorUserIds: 'user_editor',
      }) as never,
      new Reflector(),
    );
    assert.throws(
      () => guard.canActivate(mockContext('user_editor') as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('lets handler metadata override class metadata', () => {
    const guard = new AdminGuard(
      mockConfig({
        adminUserIds: 'user_admin',
        contentEditorUserIds: 'user_editor',
      }) as never,
      new Reflector(),
    );
    const ctx = mockContext('user_editor');
    Reflect.defineMetadata(ADMIN_ROLES_METADATA, ['admin'], ctx.getClass());
    Reflect.defineMetadata(
      ADMIN_ROLES_METADATA,
      ['admin', 'content-editor'],
      ctx.getHandler(),
    );
    assert.equal(guard.canActivate(ctx as never), true);
  });

  it('falls back to class metadata when handler has none', () => {
    const guard = new AdminGuard(
      mockConfig({
        adminUserIds: 'user_admin',
        contentEditorUserIds: 'user_editor',
      }) as never,
      new Reflector(),
    );
    const ctx = mockContext('user_editor');
    Reflect.defineMetadata(
      ADMIN_ROLES_METADATA,
      ['admin', 'content-editor'],
      ctx.getClass(),
    );
    assert.equal(guard.canActivate(ctx as never), true);
  });

  it('resolves admin when userId is in both allowlists', () => {
    const guard = new AdminGuard(
      mockConfig({
        adminUserIds: 'user_both',
        contentEditorUserIds: 'user_both',
      }) as never,
      new Reflector(),
    );
    const ctx = mockContext('user_both');
    assert.equal(guard.canActivate(ctx as never), true);
    assert.equal(ctx.request.adminRole, 'admin');
  });
});
