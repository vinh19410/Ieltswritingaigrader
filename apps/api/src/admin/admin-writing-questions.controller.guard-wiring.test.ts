import 'reflect-metadata';
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { GUARDS_METADATA, METHOD_METADATA, PATH_METADATA } from '@nestjs/common/constants';
import { RequestMethod } from '@nestjs/common';
import { AuthGuard } from '../auth/auth.guard';
import { AdminGuard } from '../auth/admin.guard';
import { ADMIN_ROLES_METADATA } from '../auth/require-admin-roles.decorator';
import { AdminWritingQuestionsController } from './admin-writing-questions.controller';

const HANDLER_NAMES = [
  'list',
  'triggerCrawl',
  'crawlStatus',
  'getById',
  'getWritingGuide',
  'getCollocations',
  'getSampleEssay',
  'create',
  'uploadImage',
  'bulkSetStatus',
  'update',
  'updateWritingGuide',
  'updateCollocations',
  'updateSampleEssay',
  'setStatus',
  'archive',
  'removeWatermark',
  'generateWritingGuide',
  'generateCollocations',
  'generateSampleEssay',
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

  it('opens the whole questions controller to both admin roles via class-level role metadata', () => {
    const roles = Reflect.getMetadata(
      ADMIN_ROLES_METADATA,
      AdminWritingQuestionsController,
    ) as string[] | undefined;

    assert.deepEqual(roles, ['admin', 'content-editor']);
  });

  it('keeps every questions handler free of role metadata overrides', () => {
    for (const name of HANDLER_NAMES) {
      const handler = AdminWritingQuestionsController.prototype[
        name as keyof typeof AdminWritingQuestionsController.prototype
      ];
      const roles = Reflect.getMetadata(ADMIN_ROLES_METADATA, handler as object);
      assert.equal(
        roles,
        undefined,
        `${name} must inherit the class-level role metadata`,
      );
    }
  });

  it('declares the literal crawl-status GET before the single-segment :id GET', () => {
    const prototype = AdminWritingQuestionsController.prototype as unknown as Record<
      string,
      () => unknown
    >;
    const declarationOrder = Object.getOwnPropertyNames(prototype);
    assert.ok(
      declarationOrder.indexOf('crawlStatus') < declarationOrder.indexOf('getById'),
      'crawlStatus must be declared before getById so the param route cannot swallow the literal path',
    );

    const crawlRoute = Reflect.getMetadata(
      PATH_METADATA,
      prototype.crawlStatus as object,
    ) as string;
    const crawlMethod = Reflect.getMetadata(
      METHOD_METADATA,
      prototype.crawlStatus as object,
    ) as RequestMethod;
    const byIdRoute = Reflect.getMetadata(PATH_METADATA, prototype.getById as object) as string;
    const byIdMethod = Reflect.getMetadata(
      METHOD_METADATA,
      prototype.getById as object,
    ) as RequestMethod;

    assert.equal(crawlRoute, 'crawl-status');
    assert.equal(crawlMethod, RequestMethod.GET);
    assert.equal(byIdRoute, ':id');
    assert.equal(byIdMethod, RequestMethod.GET);
  });
});
