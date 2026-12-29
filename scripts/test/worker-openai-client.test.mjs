import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const WORKER_SRC = fileURLToPath(new URL('../../apps/api-worker/src/', import.meta.url));

// createWorkerOpenAi keeps the AI key out of provider errors. A client created elsewhere would not.
const CREATES_CLIENT = /\bnew\s+(?:Azure)?OpenAI\s*\(/;
// Catches a client class imported under another name. `import type` and named helpers stay allowed.
const IMPORTS_CLIENT_CLASS =
  /^import\s+(?!type\s)(?:\w+|\*\s+as\s+\w+|\{[^}]*\b(?:Azure)?OpenAI\b[^}]*\})[^;'"]*from\s+['"]openai['"]/m;

test('the Worker creates OpenAI clients only in utils/openai-client.ts', () => {
  const creators = readdirSync(WORKER_SRC, { recursive: true })
    .filter((file) => file.endsWith('.ts'))
    .filter((file) => {
      const source = readFileSync(path.join(WORKER_SRC, file), 'utf8');
      return CREATES_CLIENT.test(source) || IMPORTS_CLIENT_CLASS.test(source);
    })
    .map((file) => file.split(path.sep).join('/'));

  assert.deepEqual(creators, ['utils/openai-client.ts']);
});
