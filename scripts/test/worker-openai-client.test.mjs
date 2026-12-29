import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';

const WORKER_SRC = fileURLToPath(new URL('../../apps/api-worker/src/', import.meta.url));

// createWorkerOpenAi keeps the AI key out of provider errors. A client created elsewhere would not.
test('the Worker creates OpenAI clients only in utils/openai-client.ts', () => {
  const creators = readdirSync(WORKER_SRC, { recursive: true })
    .filter((file) => file.endsWith('.ts'))
    .filter((file) => /\bnew\s+(?:Azure)?OpenAI\s*\(/.test(readFileSync(path.join(WORKER_SRC, file), 'utf8')))
    .map((file) => file.split(path.sep).join('/'));

  assert.deepEqual(creators, ['utils/openai-client.ts']);
});
