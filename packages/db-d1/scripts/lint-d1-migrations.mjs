import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const PRAGMA_FK_OFF_RE =
  /^PRAGMA\s+(?:(?:[`"'\[]?[\w-]+[`"'\]]?)\s*\.\s*)?[`"'\[]?foreign_keys[`"'\]]?\s*(?:=\s*['"]?(?:OFF|0|FALSE|NO)['"]?|\(\s*['"]?(?:OFF|0|FALSE|NO)['"]?\s*\))$/i;

const EXPLICIT_TX_RE =
  /^(?:BEGIN(?:\s+(?:DEFERRED|IMMEDIATE|EXCLUSIVE))?(?:\s+TRANSACTION)?|COMMIT(?:\s+TRANSACTION)?|END(?:\s+TRANSACTION)?|ROLLBACK(?:\s+TRANSACTION)?(?:\s+TO(?:\s+SAVEPOINT)?\s+\S+)?|SAVEPOINT\s+\S+|RELEASE(?:\s+SAVEPOINT)?\s+\S+)$/i;

const REPLACE_STMT_RE = /\b(?:INSERT\s+OR\s+REPLACE|REPLACE\s+INTO)\b/i;

const CREATE_TABLE_RE =
  /^CREATE\s+(?:TEMP(?:ORARY)?\s+)?TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:[`"'\[]?[\w-]+[`"'\]]?\s*\.\s*)?([`"'\[]?[\w.-]+[`"'\]]?)/i;

const STRICT_SUFFIX_RE =
  /\)\s*(?:STRICT(?:\s*,\s*WITHOUT\s+ROWID)?|WITHOUT\s+ROWID\s*,\s*STRICT)$/i;

/**
 * Quote- and identifier-aware SQL scanner. Strips line/block comments outside
 * quotes/identifiers (replaced by ' '), splits on ';' outside quotes/identifiers,
 * and returns `{ raw, masked }` per statement (`masked` empties single-quoted literals).
 */
export function scanSqlStatements(sqlText) {
  const statements = [];
  let raw = '';
  let masked = '';
  const len = sqlText.length;
  let i = 0;

  const flush = () => {
    const r = raw.trim();
    const m = masked.trim();
    if (r.length > 0) statements.push({ raw: r, masked: m });
    raw = '';
    masked = '';
  };

  while (i < len) {
    const ch = sqlText[i];
    const next = sqlText[i + 1];

    if (ch === '-' && next === '-') {
      i += 2;
      while (i < len && sqlText[i] !== '\n') i++;
      if (i < len && sqlText[i] === '\n') i++;
      raw += ' ';
      masked += ' ';
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < len && !(sqlText[i] === '*' && sqlText[i + 1] === '/')) i++;
      if (i < len) i += 2;
      raw += ' ';
      masked += ' ';
      continue;
    }

    if (ch === "'") {
      raw += "'";
      masked += "''";
      i++;
      while (i < len) {
        if (sqlText[i] === "'") {
          if (sqlText[i + 1] === "'") {
            raw += "''";
            i += 2;
            continue;
          }
          raw += "'";
          i++;
          break;
        }
        raw += sqlText[i++];
      }
      continue;
    }

    if (ch === '"' || ch === '`') {
      const q = ch;
      raw += q;
      masked += q;
      i++;
      while (i < len) {
        if (sqlText[i] === q) {
          if (sqlText[i + 1] === q) {
            raw += q + q;
            masked += q + q;
            i += 2;
            continue;
          }
          raw += q;
          masked += q;
          i++;
          break;
        }
        const c = sqlText[i++];
        raw += c;
        masked += c;
      }
      continue;
    }

    if (ch === '[') {
      raw += '[';
      masked += '[';
      i++;
      while (i < len) {
        const c = sqlText[i++];
        raw += c;
        masked += c;
        if (c === ']') break;
      }
      continue;
    }

    if (ch === ';') {
      flush();
      i++;
      continue;
    }

    raw += ch;
    masked += ch;
    i++;
  }

  flush();
  return statements;
}

export function lintD1MigrationSql(sqlText, filename = '<inline>') {
  const errors = [];
  const statements = scanSqlStatements(sqlText);

  for (const { raw, masked } of statements) {
    const rawTrimmed = raw.trim();
    const maskedTrimmed = masked.trim();

    if (PRAGMA_FK_OFF_RE.test(rawTrimmed)) {
      errors.push(`${filename}: forbidden PRAGMA foreign_keys = OFF (use PRAGMA defer_foreign_keys = ON)`);
    }

    if (EXPLICIT_TX_RE.test(maskedTrimmed)) {
      errors.push(`${filename}: forbidden explicit transaction statement (BEGIN/COMMIT/END/ROLLBACK/SAVEPOINT/RELEASE)`);
    }

    if (REPLACE_STMT_RE.test(maskedTrimmed)) {
      errors.push(`${filename}: forbidden INSERT OR REPLACE / REPLACE INTO (risks ON DELETE CASCADE; use ON CONFLICT DO UPDATE)`);
    }

    const createMatch = maskedTrimmed.match(CREATE_TABLE_RE);
    if (createMatch && !STRICT_SUFFIX_RE.test(maskedTrimmed)) {
      const tableName = createMatch[1].replace(/[`"'\[\]]/g, '');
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
