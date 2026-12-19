import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

function stripSqlComments(sqlText) {
  return sqlText
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/--[^\n]*/g, '');
}

export function lintD1MigrationSql(sqlText, filename = '<inline>') {
  const errors = [];
  const clean = stripSqlComments(sqlText);

  if (/\bPRAGMA\s+foreign_keys\s*=\s*(?:OFF|0)\b/i.test(clean)) {
    errors.push(`${filename}: forbidden PRAGMA foreign_keys = OFF (use PRAGMA defer_foreign_keys = ON)`);
  }

  if (/(?:^|;)\s*(?:BEGIN(?:\s+(?:DEFERRED|IMMEDIATE|EXCLUSIVE))?(?:\s+TRANSACTION)?|COMMIT(?:\s+TRANSACTION)?|ROLLBACK(?:\s+TRANSACTION)?|SAVEPOINT\s+\S+)\s*;/im.test(clean)) {
    errors.push(`${filename}: forbidden explicit transaction statement (BEGIN/COMMIT/ROLLBACK/SAVEPOINT)`);
  }

  if (/\bINSERT\s+OR\s+REPLACE\b/i.test(clean)) {
    errors.push(`${filename}: forbidden INSERT OR REPLACE (risks ON DELETE CASCADE; use ON CONFLICT DO UPDATE)`);
  }

  // Split statements by semicolon and inspect every CREATE TABLE statement
  const statements = clean.split(';').map((s) => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    const match = stmt.match(/^CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?([`"'\[]?[\w.-]+[`"'\]]?)/i);
    if (!match) continue;
    const tableName = match[1].replace(/[`"'\[\]]/g, '');
    if (!/\)\s*(?:WITHOUT\s+ROWID\s*,\s*)?STRICT$/i.test(stmt) && !/\)\s*STRICT\s*,\s*WITHOUT\s+ROWID$/i.test(stmt)) {
      errors.push(`${filename}: CREATE TABLE "${tableName}" is missing STRICT`);
    }
  }

  return errors;
}

export function lintD1MigrationsDir(migrationsDir) {
  const entries = readdirSync(migrationsDir, { withFileTypes: true })
    .filter((e) => e.isFile() && e.name.endsWith('.sql'))
    .map((e) => e.name)
    .sort();

  if (entries.length === 0) {
    return { filesChecked: 0, errors: [`No .sql migration files found in ${migrationsDir}`] };
  }

  const errors = [];
  for (const file of entries) {
    const content = readFileSync(join(migrationsDir, file), 'utf8');
    errors.push(...lintD1MigrationSql(content, file));
  }
  return { filesChecked: entries.length, errors };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const defaultDir = resolve(fileURLToPath(new URL('../drizzle', import.meta.url)));
  const targetDir = process.argv[2] ? resolve(process.argv[2]) : defaultDir;
  const { filesChecked, errors } = lintD1MigrationsDir(targetDir);

  if (errors.length > 0) {
    console.error(`D1 migration lint FAILED (${errors.length} issue(s)):`);
    for (const err of errors) console.error(`  - ${err}`);
    process.exit(1);
  }

  console.log(`D1 migration lint PASSED (${filesChecked} file(s) checked in ${targetDir})`);
}
