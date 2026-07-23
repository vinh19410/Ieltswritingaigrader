import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import type { GradingEvalOutputRow } from './grading-eval-contracts';
import {
  createEvalConfigHash,
  createProviderEndpointHash,
} from './eval-artifact-identity';
import { runAndStampWritingFrameworkBaseline } from './stamp-writing-framework-baseline';
import {
  readGradingEvalOutputRows,
  writeGradingEvalOutputRows,
} from './write-grading-eval-output';

const PROVIDER_URL = 'https://api.openai.com/v1';
const PROVIDER_CONFIG_HASH = createProviderEndpointHash(PROVIDER_URL);
const GENERATION_CONFIG_HASH = createEvalConfigHash({
  maxAttempts: 2,
  maxCompletionTokens: 8000,
  model: 'gpt-4o-mini',
  responseFormat: 'json_object',
  surface: 'grading',
});

describe('stampWritingFrameworkBaseline', () => {
  it('pins a clean source worktree commit, tree, and grading case set into every row', async () => {
    const { expectedCommit, expectedTree, outputPath, worktree } = await createBaselineWorktree();
    await runAndStampWritingFrameworkBaseline([
      '--input', 'src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json',
      '--output', outputPath,
      '--source-worktree', worktree,
      '--expected-commit', expectedCommit,
      '--models', 'gpt-4o-mini',
      '--provider-base-url', PROVIDER_URL,
      '--repeat', '3',
      '--max-attempts', '2',
    ], async ({ outputPath: path }) => {
      await writeGradingEvalOutputRows(path, [createBaselineRow()]);
    });

    const [row] = await readGradingEvalOutputRows(outputPath);
    assert.equal(row?.metadata.sourceCommit, expectedCommit);
    assert.equal(row?.metadata.sourceTreeHash, expectedTree);
    assert.equal(typeof row?.metadata.caseSetHash, 'string');
    assert.equal(row?.metadata.sourceMaxAttempts, 2);
    assert.equal(row?.metadata.sourceProviderConfigHash, PROVIDER_CONFIG_HASH);
    assert.equal(typeof row?.metadata.sourceRunConfigHash, 'string');
    assert.equal(row?.metadata.providerConfigHash, PROVIDER_CONFIG_HASH);
    assert.equal(row?.metadata.generationConfigHash, GENERATION_CONFIG_HASH);
  });

  it('fails closed when runner provider or generation hashes disagree with stamp inputs', async () => {
    const { expectedCommit, outputPath, worktree } = await createBaselineWorktree();
    await assert.rejects(
      () => runAndStampWritingFrameworkBaseline([
        '--input', 'src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json',
        '--output', outputPath,
        '--source-worktree', worktree,
        '--expected-commit', expectedCommit,
        '--models', 'gpt-4o-mini',
        '--provider-base-url', PROVIDER_URL,
        '--repeat', '3',
        '--max-attempts', '2',
      ], async ({ outputPath: path }) => {
        await writeGradingEvalOutputRows(path, [createBaselineRow({
          providerConfigHash: 'forged-provider',
          generationConfigHash: 'forged-generation',
        })]);
      }),
      /providerConfigHash does not match/u,
    );
  });

  it('fails closed when the source worktree becomes dirty during the provider run', async () => {
    const { expectedCommit, outputPath, worktree } = await createBaselineWorktree();
    await assert.rejects(
      () => runAndStampWritingFrameworkBaseline([
        '--input', 'src/grading-evals/fixtures/writing-framework-grading-baseline-cases.json',
        '--output', outputPath,
        '--source-worktree', worktree,
        '--expected-commit', expectedCommit,
        '--models', 'gpt-4o-mini',
        '--provider-base-url', PROVIDER_URL,
        '--repeat', '3',
        '--max-attempts', '2',
      ], async ({ outputPath: path }) => {
        await writeFile(join(worktree, 'README.md'), 'mutated during run\n', 'utf8');
        await writeGradingEvalOutputRows(path, [createBaselineRow()]);
      }),
      /became dirty during baseline execution/u,
    );
  });
});

async function createBaselineWorktree(): Promise<{
  expectedCommit: string;
  expectedTree: string;
  outputPath: string;
  worktree: string;
}> {
  const worktree = await mkdtemp(join(tmpdir(), 'writing-framework-baseline-'));
  const outputDir = join(worktree, 'apps/api/src/grading-evals/output');
  const sourceDir = join(worktree, 'apps/api/src/grading-evals');
  const outputPath = join(outputDir, `baseline-${Date.now()}-${Math.random().toString(16).slice(2)}.jsonl`);
  await mkdir(outputDir, { recursive: true });
  await writeFile(join(worktree, '.gitignore'), 'apps/api/src/grading-evals/output/\n', 'utf8');
  await writeFile(join(worktree, 'README.md'), 'baseline source\n', 'utf8');
  await writeFile(
    join(sourceDir, 'call-grading-model.ts'),
    'export const GRADING_EVAL_MAX_COMPLETION_TOKENS = 8000\n',
    'utf8',
  );
  git(worktree, ['init', '-q', '-b', 'main']);
  git(worktree, ['config', 'user.email', 'test@example.com']);
  git(worktree, ['config', 'user.name', 'Test']);
  git(worktree, ['add', '.gitignore', 'README.md', 'apps/api/src/grading-evals/call-grading-model.ts']);
  git(worktree, ['commit', '-m', 'test: baseline source']);
  return {
    expectedCommit: git(worktree, ['rev-parse', 'HEAD']),
    expectedTree: git(worktree, ['rev-parse', 'HEAD^{tree}']),
    outputPath,
    worktree,
  };
}

function createBaselineRow(overrides: {
  providerConfigHash?: string;
  generationConfigHash?: string;
} = {}): GradingEvalOutputRow {
  return {
    metadata: {
      caseId: 'grading-task2-injection-001',
      model: 'gpt-4o-mini',
      repeatIndex: 0,
      attemptCount: 1,
      latencyMs: 1,
      promptTokens: 1,
      completionTokens: 1,
      totalTokens: 2,
      finishReason: 'stop',
      parseSuccess: true,
      schemaSuccess: true,
      providerConfigHash: overrides.providerConfigHash ?? PROVIDER_CONFIG_HASH,
      generationConfigHash: overrides.generationConfigHash ?? GENERATION_CONFIG_HASH,
    },
    rawOutput: '{}',
    parsedOutput: {
      overallBand: 5,
      taskResponse: criterion(5),
      coherenceCohesion: criterion(5),
      lexicalResource: criterion(5),
      grammaticalRange: criterion(5),
      errors: [],
    },
  };
}

function criterion(band: number) {
  return {
    band,
    description: 'Description.',
    strengths: ['Strength.'],
    weaknesses: ['Weakness.'],
    suggestions: ['Suggestion.'],
  };
}

function git(worktree: string, args: string[]): string {
  return execFileSync('git', ['-C', worktree, ...args], { encoding: 'utf8' }).trim();
}
