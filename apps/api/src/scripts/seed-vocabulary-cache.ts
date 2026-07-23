import { MongoClient } from 'mongodb';
import OpenAI from 'openai';
import pLimit from 'p-limit';
import { readFileSync, writeFileSync, existsSync } from 'fs';
import { resolve } from 'path';
import { vocabularyResultSchema } from '@writebuddy/contracts';
import { buildVocabularyPrompt } from '../vocabulary/vocabulary-prompt-builder';

const CONCURRENCY = 50;
const MODEL = 'gpt-4o-mini';
const DIRECTION = 'en-vi' as const;
const PROGRESS_FILE = resolve(__dirname, 'seed-progress.json');
const WORD_LIST_FILE = resolve(__dirname, 'data/ielts-word-list.json');
const BATCH_SIZE = 50;

interface Progress {
  completed: string[];
  failed: string[];
  lastBatchIndex: number;
}

function loadProgress(): Progress {
  if (existsSync(PROGRESS_FILE)) {
    return JSON.parse(readFileSync(PROGRESS_FILE, 'utf-8'));
  }
  return { completed: [], failed: [], lastBatchIndex: 0 };
}

function saveProgress(progress: Progress): void {
  writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
}

async function callWithRetry(
  openai: OpenAI,
  system: string,
  user: string,
  maxAttempts = 3,
): Promise<string> {
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await openai.chat.completions.create({
        model: MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: user },
        ],
        response_format: { type: 'json_object' },
        max_completion_tokens: 1024,
      });
      return response.choices[0]?.message?.content ?? '';
    } catch (err: any) {
      const status = err?.status ?? err?.response?.status;
      if (status === 429 || status >= 500) {
        const delay = Math.pow(2, attempt) * 1000;
        console.warn(`  ⚠ Attempt ${attempt} failed (${status}), retrying in ${delay}ms...`);
        await new Promise((r) => setTimeout(r, delay));
        if (attempt === maxAttempts) throw err;
      } else {
        throw err;
      }
    }
  }
  throw new Error('Unreachable');
}

async function seedWord(
  openai: OpenAI,
  collection: any,
  word: string,
): Promise<'success' | 'skip' | 'fail'> {
  const existing = await collection.findOne({ word, direction: DIRECTION });
  if (existing) return 'skip';

  const { system, user } = buildVocabularyPrompt(word, DIRECTION);

  let aiText: string;
  try {
    aiText = await callWithRetry(openai, system, user);
  } catch {
    return 'fail';
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(aiText);
  } catch {
    return 'fail';
  }

  const validated = vocabularyResultSchema.safeParse(parsed);
  if (!validated.success) return 'fail';

  try {
    await collection.insertOne({ ...validated.data, createdAt: new Date() });
  } catch (err: any) {
    if (err?.code === 11000) return 'skip';
    return 'fail';
  }

  return 'success';
}

async function main() {
  if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI required');
  if (!process.env.MONGODB_DB_NAME) throw new Error('MONGODB_DB_NAME required');
  if (!process.env.OPENAI_API_KEY) throw new Error('OPENAI_API_KEY required');

  const words: string[] = JSON.parse(readFileSync(WORD_LIST_FILE, 'utf-8'));
  console.log(`📚 Loaded ${words.length} words`);

  const progress = loadProgress();
  const completedSet = new Set(progress.completed);
  const failedSet = new Set(progress.failed);
  const remaining = words.filter((w) => !completedSet.has(w));
  console.log(`📊 Progress: ${progress.completed.length} done, ${progress.failed.length} failed, ${remaining.length} remaining`);

  const client = new MongoClient(process.env.MONGODB_URI);
  await client.connect();
  const db = client.db(process.env.MONGODB_DB_NAME);
  const collection = db.collection('vocabulary_cache');

  await collection.createIndex({ word: 1, direction: 1 }, { unique: true });

  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    baseURL: process.env.OPENAI_BASE_URL,
  });

  // Test connection
  console.log('🔌 Testing OpenAI connection...');
  const { system, user } = buildVocabularyPrompt('test', DIRECTION);
  await callWithRetry(openai, system, user);
  console.log('✓ OpenAI connection OK');

  const limit = pLimit(CONCURRENCY);
  const startTime = Date.now();
  let successCount = 0;
  let failCount = 0;
  let skipCount = 0;

  const batches: string[][] = [];
  for (let i = 0; i < remaining.length; i += BATCH_SIZE) {
    batches.push(remaining.slice(i, i + BATCH_SIZE));
  }

  let shuttingDown = false;
  process.on('SIGINT', () => {
    console.log('\n🛑 Graceful shutdown... saving progress');
    shuttingDown = true;
  });

  for (let bi = 0; bi < batches.length; bi++) {
    if (shuttingDown) break;

    const batch = batches[bi];
    const results = await Promise.all(
      batch.map((word) =>
        limit(async () => {
          if (shuttingDown) return { word, result: 'skip' as const };
          const result = await seedWord(openai, collection, word);
          const total = progress.completed.length + successCount + failCount + skipCount + 1;
          const icon = result === 'success' ? '✓' : result === 'skip' ? '→' : '✗';
          console.log(`  [${total}/${words.length}] ${icon} "${word}"`);
          return { word, result };
        }),
      ),
    );

    for (const { word, result } of results) {
      if (result === 'success') {
        successCount++;
        progress.completed.push(word);
      } else if (result === 'fail') {
        failCount++;
        if (!failedSet.has(word)) {
          progress.failed.push(word);
          failedSet.add(word);
        }
      } else {
        skipCount++;
        if (!completedSet.has(word)) progress.completed.push(word);
      }
    }

    saveProgress(progress);

    const elapsed = (Date.now() - startTime) / 1000;
    const processed = successCount + failCount + skipCount;
    const rate = processed / elapsed;
    const eta = remaining.length > processed ? Math.round((remaining.length - processed) / rate) : 0;
    console.log(
      `--- Batch ${bi + 1}/${batches.length} | Success: ${successCount} | Failed: ${failCount} | Skipped: ${skipCount} | ETA: ${eta}s`,
    );
  }

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  console.log(`\n✅ Done in ${elapsed}s | Success: ${successCount} | Failed: ${failCount} | Skipped: ${skipCount}`);
  console.log(`📦 Total cached: ${progress.completed.length}`);

  await client.close();
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
