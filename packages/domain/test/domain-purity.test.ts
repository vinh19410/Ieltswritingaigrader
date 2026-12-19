import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { describe, it } from 'node:test';

const SRC_ROOT = resolve(import.meta.dirname, '..', 'src');

function listTsFiles(dir: string, acc: string[] = []): string[] {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      listTsFiles(full, acc);
    } else if (entry.name.endsWith('.ts')) {
      acc.push(full);
    }
  }
  return acc;
}

const FORBIDDEN_SPECIFIERS = [
  /^@nestjs(\/|$)/,
  /^mongodb(\/|$)/,
  /^express(\/|$)/,
  /^node:/,
  /^child_process(\/|$)/,
  /^fs(\/|$)/,
  /^path(\/|$)/,
  /^crypto(\/|$)/,
  /^os(\/|$)/,
  /^buffer(\/|$)/,
  /^openai(\/|$)/,
];

const MODULE_IMPORT_RE =
  /(?:(?:import|export)\s+(?:type\s+)?[\s\S]*?\s+from\s+|import\s*\(\s*|require\s*\(\s*)['"]([^'"]+)['"]/g;

const FORBIDDEN_GLOBALS: ReadonlyArray<{ label: string; pattern: RegExp }> = [
  { label: 'Buffer', pattern: /\bBuffer\b/ },
  { label: 'process.env', pattern: /\bprocess\.env\b/ },
  { label: 'child_process', pattern: /\bchild_process\b/ },
];

describe('@writebuddy/domain purity invariants', () => {
  const files = listTsFiles(SRC_ROOT).sort();

  it('contains pure TypeScript domain source files', () => {
    assert.ok(files.length >= 40, `Expected >=40 domain files, found ${files.length}`);
  });

  it('has zero forbidden framework, database, Node builtin, Buffer, or process.env references', () => {
    const violations: string[] = [];

    for (const file of files) {
      const rel = relative(SRC_ROOT, file);
      const source = readFileSync(file, 'utf8');

      for (const match of source.matchAll(MODULE_IMPORT_RE)) {
        const spec = match[1];
        if (FORBIDDEN_SPECIFIERS.some((re) => re.test(spec))) {
          violations.push(`${rel}: forbidden module specifier "${spec}"`);
        }
        if ((spec.startsWith('./') || spec.startsWith('../')) && !spec.endsWith('.js')) {
          violations.push(`${rel}: relative ESM import missing .js suffix "${spec}"`);
        }
      }

      for (const { label, pattern } of FORBIDDEN_GLOBALS) {
        if (pattern.test(source)) {
          violations.push(`${rel}: forbidden global/token "${label}"`);
        }
      }
    }

    assert.deepEqual(violations, []);
  });
});
