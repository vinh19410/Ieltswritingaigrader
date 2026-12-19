import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { describe, it } from 'node:test';
import { lintD1MigrationsDir, lintD1MigrationSql } from '../scripts/lint-d1-migrations.mjs';

const DRIZZLE_DIR = resolve(import.meta.dirname, '..', 'drizzle');

describe('D1 migration SQL linter', () => {
  it('passes on all generated migrations in packages/db-d1/drizzle', () => {
    const result = lintD1MigrationsDir(DRIZZLE_DIR);
    assert.ok(result.filesChecked >= 1, 'Expected at least 1 migration file');
    assert.deepEqual(result.errors, []);
  });

  it('fails on PRAGMA foreign_keys = OFF, explicit transactions, INSERT OR REPLACE, and non-STRICT tables', () => {
    const badSql = `
      PRAGMA foreign_keys = OFF;
      BEGIN TRANSACTION;
      CREATE TABLE foo (id TEXT PRIMARY KEY);
      INSERT OR REPLACE INTO foo (id) VALUES ('1');
      COMMIT;
    `;
    const errors = lintD1MigrationSql(badSql, 'bad.sql');
    assert.ok(errors.some((e) => e.includes('PRAGMA foreign_keys = OFF')));
    assert.ok(errors.some((e) => e.includes('explicit transaction')));
    assert.ok(errors.some((e) => e.includes('INSERT OR REPLACE')));
    assert.ok(errors.some((e) => e.includes('missing STRICT')));
  });

  it('allows PRAGMA defer_foreign_keys = ON and STRICT tables with CHECK constraints', () => {
    const goodSql = `
      PRAGMA defer_foreign_keys = ON;
      CREATE TABLE ok_table (
        id TEXT PRIMARY KEY NOT NULL,
        created_at TEXT NOT NULL,
        CONSTRAINT chk_utc CHECK (length(created_at) = 24 AND created_at LIKE '%Z')
      ) STRICT;
    `;
    assert.deepEqual(lintD1MigrationSql(goodSql, 'good.sql'), []);
  });
});
