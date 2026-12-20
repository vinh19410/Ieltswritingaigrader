import { closeSync, createReadStream, openSync, readFileSync, readSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import type { MongoQuestionDoc } from './types.ts';
import { isPlainRecord } from './utf8-nfc-escape.ts';

function peekFirstNonWhitespaceChar(filePath: string): string {
  const fd = openSync(filePath, 'r');
  try {
    const buf = Buffer.alloc(4096);
    const bytesRead = readSync(fd, buf, 0, buf.length, 0);
    const snippet = buf.subarray(0, bytesRead).toString('utf8').replace(/^\uFEFF/, '').trimStart();
    return snippet[0] ?? '';
  } finally {
    closeSync(fd);
  }
}

export async function readQuestionsFromFile(inputPath: string): Promise<MongoQuestionDoc[]> {
  const firstChar = peekFirstNonWhitespaceChar(inputPath);
  if (!firstChar) return [];

  if (firstChar === '[') {
    const raw = readFileSync(inputPath, 'utf8').replace(/^\uFEFF/, '');
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) throw new Error(`Expected JSON array in ${inputPath}`);
    return parsed.map((item, idx) => {
      if (!isPlainRecord(item)) throw new Error(`Invalid JSON object at array index ${idx}`);
      return item as MongoQuestionDoc;
    });
  }

  const docs: MongoQuestionDoc[] = [];
  const rl = createInterface({
    input: createReadStream(inputPath, { encoding: 'utf8' }),
    crlfDelay: Infinity,
  });
  let lineNo = 0;
  for await (const line of rl) {
    lineNo += 1;
    const trimmed = (lineNo === 1 ? line.replace(/^\uFEFF/, '') : line).trim();
    if (!trimmed) continue;
    const parsed: unknown = JSON.parse(trimmed);
    if (!isPlainRecord(parsed)) throw new Error(`Invalid NDJSON object at line ${lineNo}`);
    docs.push(parsed as MongoQuestionDoc);
  }
  return docs;
}

interface DynamicMongoClient {
  connect(): Promise<unknown>;
  db(name: string): {
    collection(name: string): {
      find(filter: Record<string, unknown>): {
        sort(spec: Record<string, number>): { toArray(): Promise<unknown[]> };
      };
    };
  };
  close(): Promise<void>;
}

export type MongoClientConstructor = new (
  uri: string,
  opts?: Record<string, unknown>,
) => DynamicMongoClient;

export async function loadMongoClientConstructor(): Promise<MongoClientConstructor> {
  const moduleName = 'mongodb';
  try {
    const mod = (await import(moduleName)) as { MongoClient?: MongoClientConstructor };
    if (typeof mod.MongoClient === 'function') return mod.MongoClient;
  } catch {
    // Fallback to apps/api workspace dependency under pnpm strict resolution
  }
  const apiPkgPath = resolve(dirname(fileURLToPath(import.meta.url)), '../../apps/api/package.json');
  const requireFromApi = createRequire(apiPkgPath);
  const mod = requireFromApi('mongodb') as { MongoClient?: MongoClientConstructor };
  if (typeof mod.MongoClient !== 'function') {
    throw new Error('Failed to resolve MongoClient constructor from mongodb package');
  }
  return mod.MongoClient;
}

export async function readQuestionsFromMongo(
  mongoUri: string,
  dbName: string,
  collectionName = 'writing_questions',
): Promise<MongoQuestionDoc[]> {
  if (!mongoUri.trim()) throw new Error('mongoUri is required');
  if (!dbName.trim()) throw new Error('dbName is required');

  const MongoClient = await loadMongoClientConstructor();
  const client = new MongoClient(mongoUri, { readPreference: 'secondaryPreferred' });
  await client.connect();
  try {
    const rawDocs = await client
      .db(dbName)
      .collection(collectionName)
      .find({})
      .sort({ _id: 1 })
      .toArray();
    return rawDocs.map((doc, idx) => {
      if (!isPlainRecord(doc)) throw new Error(`Invalid Mongo document at index ${idx}`);
      return doc as MongoQuestionDoc;
    });
  } finally {
    await client.close();
  }
}
