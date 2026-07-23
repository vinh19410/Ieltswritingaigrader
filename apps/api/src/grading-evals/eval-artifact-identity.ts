import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import type { WritingFrameworkEvalCase } from './grading-eval-contracts';

export async function createEvalArtifactHash(path: string): Promise<string> {
  const content = await readFile(path);
  return createHash('sha256').update(content).digest('hex');
}

export function createEvalConfigHash(value: Record<string, unknown>): string {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

export function createProviderEndpointHash(baseUrl: string | undefined): string {
  const normalized = baseUrl ? normalizeProviderBaseUrl(baseUrl) : 'https://api.openai.com/v1';
  return createHash('sha256').update(normalized).digest('hex');
}

export function normalizeProviderBaseUrl(baseUrl: string): string {
  const url = new URL(baseUrl.trim());
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new Error('Provider base URL must use HTTP or HTTPS');
  }
  if (url.username || url.password) throw new Error('Provider base URL credentials are forbidden');
  return url.toString().replace(/\/+$/u, '');
}

export function createFrameworkGradingCaseSetHash(cases: WritingFrameworkEvalCase[]): string {
  const gradingCases = cases
    .filter((evalCase) => evalCase.surface === undefined || evalCase.surface === 'grading')
    .map((evalCase) => ({
      essay: 'essay' in evalCase ? evalCase.essay : undefined,
      id: evalCase.id,
      question: evalCase.question,
      target: 'target' in evalCase ? evalCase.target : undefined,
      task: evalCase.task,
      type: evalCase.type,
    }))
    .sort((left, right) => left.id.localeCompare(right.id));
  return createHash('sha256').update(JSON.stringify(gradingCases)).digest('hex');
}
