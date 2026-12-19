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

  it('catches all SQLite PRAGMA foreign_keys off variants', () => {
    const variants = [
      'PRAGMA foreign_keys = OFF;',
      'PRAGMA foreign_keys = 0;',
      'PRAGMA foreign_keys = FALSE;',
      'PRAGMA foreign_keys = NO;',
      "PRAGMA foreign_keys = 'OFF';",
      'PRAGMA foreign_keys = "OFF";',
      'PRAGMA foreign_keys(OFF);',
      'PRAGMA foreign_keys(0);',
      "PRAGMA foreign_keys('OFF');",
      'PRAGMA main.foreign_keys = 0;',
      'PRAGMA "main"."foreign_keys" = \'NO\'',
    ];
    for (const sql of variants) {
      const errors = lintD1MigrationSql(sql, 'fk.sql');
      assert.ok(
        errors.some((e) => e.includes('PRAGMA foreign_keys = OFF')),
        `Expected error for: ${sql}`,
      );
    }
  });

  it('catches explicit transactions, savepoints, EOF statements without semicolon, and REPLACE INTO', () => {
    const txVariants = [
      'BEGIN',
      'COMMIT',
      'ROLLBACK',
      'BEGIN IMMEDIATE TRANSACTION;',
      'END TRANSACTION;',
      'END',
      'SAVEPOINT sp1;',
      'ROLLBACK TO sp1;',
      'ROLLBACK TO SAVEPOINT sp1;',
      'RELEASE sp1;',
      'RELEASE SAVEPOINT sp1;',
    ];
    for (const sql of txVariants) {
      const errors = lintD1MigrationSql(sql, 'tx.sql');
      assert.ok(
        errors.some((e) => e.includes('explicit transaction')),
        `Expected explicit transaction error for: ${sql}`,
      );
    }

    for (const sql of [
      "INSERT OR REPLACE INTO foo (id) VALUES ('1');",
      "REPLACE INTO foo (id) VALUES ('1');",
    ]) {
      const errors = lintD1MigrationSql(sql, 'replace.sql');
      assert.ok(
        errors.some((e) => e.includes('INSERT OR REPLACE')),
        `Expected replace error for: ${sql}`,
      );
    }

    for (const sql of [
      'CREATE TABLE foo (id TEXT PRIMARY KEY);',
      'CREATE TEMP TABLE tmp_foo (id INTEGER PRIMARY KEY);',
      'CREATE TABLE main.bar (id TEXT PRIMARY KEY) WITHOUT ROWID;',
    ]) {
      const errors = lintD1MigrationSql(sql, 'strict.sql');
      assert.ok(
        errors.some((e) => e.includes('missing STRICT')),
        `Expected missing STRICT error for: ${sql}`,
      );
    }
  });

  it('avoids false positives on string literals, comments, PRAGMA ON, and STRICT variants', () => {
    const goodSql = `
      -- PRAGMA foreign_keys = OFF; BEGIN; REPLACE INTO fake
      /* INSERT OR REPLACE INTO fake (id) VALUES ('1'); */
      PRAGMA defer_foreign_keys = ON;
      PRAGMA foreign_keys = ON;
      CREATE TABLE ok_table (
        id TEXT PRIMARY KEY NOT NULL,
        semi TEXT NOT NULL DEFAULT 'a;b',
        dash TEXT NOT NULL DEFAULT '--not-comment',
        block TEXT NOT NULL DEFAULT '/* not-comment */',
        escaped TEXT NOT NULL DEFAULT 'it''s;fine',
        created_at TEXT NOT NULL,
        CONSTRAINT chk_utc CHECK (length(created_at) = 24 AND created_at LIKE '%Z')
      ) STRICT;
      CREATE TABLE kv_store (
        k TEXT PRIMARY KEY NOT NULL,
        v TEXT NOT NULL
      ) WITHOUT ROWID, STRICT;
      CREATE TABLE kv_store_rev (
        k TEXT PRIMARY KEY NOT NULL,
        v TEXT NOT NULL
      ) STRICT, WITHOUT ROWID;
      INSERT INTO ok_table (id, semi, dash, block, escaped, created_at)
        VALUES ('1', 'REPLACE INTO foo', 'BEGIN; COMMIT;', 'PRAGMA foreign_keys = OFF', 'ok', '2026-12-19T00:00:00.000Z');
    `;
    assert.deepEqual(lintD1MigrationSql(goodSql, 'good.sql'), []);
  });
});
