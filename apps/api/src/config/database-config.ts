import { registerAs } from '@nestjs/config';

export const databaseConfig = registerAs('database', () => ({
  uri: process.env.MONGODB_URI ?? 'mongodb://localhost:27017',
  dbName: process.env.MONGODB_DB_NAME ?? 'ielts_writing_ai_grader',
  appName: 'ielts-writing-ai-grader-api',
  serverSelectionTimeoutMs: Number(process.env.MONGODB_TIMEOUT_MS) || 10000,
}));

export type DatabaseConfig = ReturnType<typeof databaseConfig>;
