import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ForbiddenException } from '@nestjs/common';
import { AdminGuard } from './admin.guard';

function mockConfig(adminUserIds?: string) {
  return {
    get(key: string) {
      if (key === 'ADMIN_USER_IDS') return adminUserIds;
      return undefined;
    },
  };
}

function mockContext(userId?: string) {
  return {
    switchToHttp() {
      return {
        getRequest() {
          return userId === undefined ? {} : { userId };
        },
      };
    },
  };
}

describe('AdminGuard', () => {
  it('allows allowlisted userId', () => {
    const guard = new AdminGuard(mockConfig('user_admin,user_other') as never);
    assert.equal(guard.canActivate(mockContext('user_admin') as never), true);
  });

  it('denies non-member userId with ForbiddenException', () => {
    const guard = new AdminGuard(mockConfig('user_admin') as never);
    assert.throws(
      () => guard.canActivate(mockContext('user_student') as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('denies everyone when allowlist is empty', () => {
    const guard = new AdminGuard(mockConfig('') as never);
    assert.throws(
      () => guard.canActivate(mockContext('user_admin') as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('denies when allowlist is missing', () => {
    const guard = new AdminGuard(mockConfig(undefined) as never);
    assert.throws(
      () => guard.canActivate(mockContext('user_admin') as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });

  it('denies when userId is missing after AuthGuard', () => {
    const guard = new AdminGuard(mockConfig('user_admin') as never);
    assert.throws(
      () => guard.canActivate(mockContext(undefined) as never),
      (err: unknown) => err instanceof ForbiddenException,
    );
  });
});
