import assert from 'node:assert/strict';
import { afterEach, describe, it } from 'node:test';
import { AppController } from './app.controller';

describe('AppController', () => {
  afterEach(() => {
    delete process.env.APP_VERSION;
    delete process.env.BUILD_AT;
    delete process.env.GIT_SHA;
  });

  it('returns public version metadata without touching MongoDB', () => {
    process.env.APP_VERSION = '9.9.9-test';
    process.env.BUILD_AT = '2026-07-02T15:00:00Z';
    process.env.GIT_SHA = 'abc123';
    const db = {
      async command() {
        throw new Error('version endpoint should not ping MongoDB');
      },
    };
    const controller = new AppController(db as never);

    assert.deepEqual(controller.getVersion(), {
      service: 'writebuddy-api',
      version: '9.9.9-test',
      buildAt: '2026-07-02T15:00:00Z',
      commit: 'abc123',
    });
  });
});
