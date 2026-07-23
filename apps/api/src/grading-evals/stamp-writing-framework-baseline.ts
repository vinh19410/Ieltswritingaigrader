import { execFile, spawn } from 'node:child_process';
import { access } from 'node:fs/promises';
import { promisify } from 'node:util';
import { resolve, sep } from 'node:path';
import {
  createEvalConfigHash,
  createFrameworkGradingCaseSetHash,
  createProviderEndpointHash,
  normalizeProviderBaseUrl,
} from './eval-artifact-identity';
import { loadWritingFrameworkEvalCases } from './load-grading-eval-cases';
import {
  readGradingEvalOutputRows,
  writeGradingEvalOutputRows,
} from './write-grading-eval-output';

const execFileAsync = promisify(execFile);

interface BaselineRunOptions {
  inputPath: string;
  maxAttempts: number;
  models: string[];
  outputPath: string;
  providerBaseUrl: string;
  repeat: number;
  sourceWorktree: string;
}

type BaselineRunner = (options: BaselineRunOptions) => Promise<void>;

export async function runAndStampWritingFrameworkBaseline(
  rawArgs: string[] = process.argv.slice(2),
  runBaseline: BaselineRunner = runSourceBaseline,
): Promise<void> {
  const args = parseArgs(rawArgs[0] === '--' ? rawArgs.slice(1) : rawArgs);
  const sourceWorktree = resolve(args.sourceWorktree);
  const inputPath = resolve(args.inputPath);
  const outputPath = resolve(args.outputPath);
  const safeOutputDir = resolve(sourceWorktree, 'apps/api/src/grading-evals/output');
  if (!outputPath.startsWith(`${safeOutputDir}${sep}`)) {
    throw new Error('Baseline output must be inside the source worktree apps/api/src/grading-evals/output directory');
  }
  await assertFileDoesNotExist(outputPath);

  const sourceCommit = await git(sourceWorktree, ['rev-parse', 'HEAD']);
  if (sourceCommit !== args.expectedCommit) {
    throw new Error(`Baseline worktree HEAD ${sourceCommit} does not match expected commit ${args.expectedCommit}`);
  }
  const status = await git(sourceWorktree, ['status', '--porcelain']);
  if (status) throw new Error('Baseline worktree must be clean before baseline execution');
  const sourceTreeHash = await git(sourceWorktree, ['rev-parse', 'HEAD^{tree}']);
  const sourceMaxCompletionTokens = await readSourceMaxCompletionTokens(sourceWorktree, sourceCommit);
  const caseSetHash = createFrameworkGradingCaseSetHash(
    await loadWritingFrameworkEvalCases(inputPath),
  );
  const sourceRunConfigHash = createEvalConfigHash({
    maxAttempts: args.maxAttempts,
    maxCompletionTokens: sourceMaxCompletionTokens,
    models: [...args.models].sort(),
    repeat: args.repeat,
    responseFormat: 'json_object',
    surface: 'grading',
  });
  const sourceProviderConfigHash = createProviderEndpointHash(args.providerBaseUrl);

  await runBaseline({
    inputPath,
    maxAttempts: args.maxAttempts,
    models: args.models,
    outputPath,
    providerBaseUrl: args.providerBaseUrl,
    repeat: args.repeat,
    sourceWorktree,
  });

  // Re-check identity after the provider run so a dirty/swapped worktree cannot
  // keep pre-run commit/tree provenance (closes post-run TOCTOU).
  await assertBaselineSourceIdentity(sourceWorktree, {
    expectedCommit: args.expectedCommit,
    sourceTreeHash,
  });

  const rows = await readGradingEvalOutputRows(outputPath);
  if (rows.length === 0) throw new Error('Baseline runs contain no rows');
  const rowsWithRunnerIdentity = bindBaselineRunnerProvenance(rows, {
    models: args.models,
    sourceMaxAttempts: args.maxAttempts,
    sourceMaxCompletionTokens,
    sourceProviderConfigHash,
  });

  await writeGradingEvalOutputRows(outputPath, rowsWithRunnerIdentity.map((row) => ({
    ...row,
    metadata: {
      ...row.metadata,
      caseSetHash,
      sourceCommit,
      sourceMaxAttempts: args.maxAttempts,
      sourceMaxCompletionTokens,
      sourceProviderConfigHash,
      sourceRunConfigHash,
      sourceTreeHash,
    },
  })));
  console.log(`Ran and stamped ${rowsWithRunnerIdentity.length} baseline row(s) from ${sourceCommit}.`);
}

function parseArgs(args: string[]): {
  expectedCommit: string;
  inputPath: string;
  maxAttempts: number;
  models: string[];
  outputPath: string;
  providerBaseUrl: string;
  repeat: number;
  sourceWorktree: string;
} {
  const values = new Map<string, string>();
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!flag?.startsWith('--') || !value || value.startsWith('--')) {
      throw new Error(usage());
    }
    values.set(flag.slice(2), value);
  }
  const inputPath = values.get('input');
  const outputPath = values.get('output');
  const sourceWorktree = values.get('source-worktree');
  const expectedCommit = values.get('expected-commit');
  const providerBaseUrl = values.get('provider-base-url');
  const models = values.get('models')?.split(',').map((model) => model.trim()).filter(Boolean) ?? [];
  const repeat = Number(values.get('repeat'));
  const maxAttempts = Number(values.get('max-attempts'));
  if (!inputPath || !outputPath || !sourceWorktree || !expectedCommit || !providerBaseUrl || models.length === 0 ||
    !Number.isInteger(repeat) || repeat < 3 || !Number.isInteger(maxAttempts) || maxAttempts < 1 || values.size !== 8) {
    throw new Error(usage());
  }
  return {
    expectedCommit,
    inputPath,
    maxAttempts,
    models,
    outputPath,
    providerBaseUrl: normalizeProviderBaseUrl(providerBaseUrl),
    repeat,
    sourceWorktree,
  };
}

async function git(worktree: string, args: string[]): Promise<string> {
  const { stdout } = await execFileAsync('git', ['-C', worktree, ...args], { encoding: 'utf8' });
  return stdout.trim();
}

async function readSourceMaxCompletionTokens(worktree: string, sourceCommit: string): Promise<number> {
  const source = await git(worktree, [
    'show',
    `${sourceCommit}:apps/api/src/grading-evals/call-grading-model.ts`,
  ]);
  const match = source.match(/GRADING_EVAL_MAX_COMPLETION_TOKENS\s*=\s*(\d+)/u);
  const value = Number(match?.[1]);
  if (!Number.isInteger(value) || value < 1) {
    throw new Error('Unable to resolve baseline max completion tokens from target source');
  }
  return value;
}

async function assertFileDoesNotExist(path: string): Promise<void> {
  try {
    await access(path);
  } catch {
    return;
  }
  throw new Error('Baseline output already exists; use a fresh unique output path');
}

async function assertBaselineSourceIdentity(
  worktree: string,
  expected: { expectedCommit: string; sourceTreeHash: string },
): Promise<void> {
  const sourceCommit = await git(worktree, ['rev-parse', 'HEAD']);
  if (sourceCommit !== expected.expectedCommit) {
    throw new Error(
      `Baseline worktree HEAD changed during run: ${sourceCommit} does not match expected commit ${expected.expectedCommit}`,
    );
  }
  const status = await git(worktree, ['status', '--porcelain']);
  if (status) {
    throw new Error('Baseline worktree became dirty during baseline execution');
  }
  const sourceTreeHash = await git(worktree, ['rev-parse', 'HEAD^{tree}']);
  if (sourceTreeHash !== expected.sourceTreeHash) {
    throw new Error(
      `Baseline worktree tree changed during run: ${sourceTreeHash} does not match ${expected.sourceTreeHash}`,
    );
  }
}

function bindBaselineRunnerProvenance(
  rows: Awaited<ReturnType<typeof readGradingEvalOutputRows>>,
  expected: {
    models: string[];
    sourceMaxAttempts: number;
    sourceMaxCompletionTokens: number;
    sourceProviderConfigHash: string;
  },
): Awaited<ReturnType<typeof readGradingEvalOutputRows>> {
  const expectedModels = new Set(expected.models);
  const anyRunnerProvider = rows.some((row) => Boolean(row.metadata.providerConfigHash));
  const anyRunnerGeneration = rows.some((row) => Boolean(row.metadata.generationConfigHash));

  return rows.map((row) => {
    if (row.metadata.baselineArtifactHash) {
      throw new Error('Baseline rows must not reference a candidate baseline artifact');
    }
    if (row.metadata.candidateCommit || row.metadata.candidateTreeHash) {
      throw new Error('Baseline rows must not carry candidate commit/tree identity');
    }
    if (!expectedModels.has(row.metadata.model)) {
      throw new Error(`Baseline row model ${row.metadata.model} is outside stamped models`);
    }

    const expectedGenerationConfigHash = createEvalConfigHash({
      maxAttempts: expected.sourceMaxAttempts,
      maxCompletionTokens: expected.sourceMaxCompletionTokens,
      model: row.metadata.model,
      responseFormat: 'json_object',
      surface: 'grading',
    });

    // Modern runners must already match. Legacy develop runners omit both hashes;
    // only then may stamp bind the verified CLI/source identity onto the artifact.
    if (anyRunnerProvider || row.metadata.providerConfigHash) {
      if (row.metadata.providerConfigHash !== expected.sourceProviderConfigHash) {
        throw new Error(
          'Baseline runner providerConfigHash does not match stamped --provider-base-url',
        );
      }
    }
    if (anyRunnerGeneration || row.metadata.generationConfigHash) {
      if (row.metadata.generationConfigHash !== expectedGenerationConfigHash) {
        throw new Error(
          'Baseline runner generationConfigHash does not match stamped generation limits',
        );
      }
    }

    return {
      ...row,
      metadata: {
        ...row.metadata,
        providerConfigHash: expected.sourceProviderConfigHash,
        generationConfigHash: expectedGenerationConfigHash,
      },
    };
  });
}

async function runSourceBaseline(options: BaselineRunOptions): Promise<void> {
  await new Promise<void>((resolvePromise, reject) => {
    const child = spawn('pnpm', [
      'exec', 'tsx', 'src/grading-evals/run-grading-eval.ts', '--',
      '--input', options.inputPath,
      '--models', options.models.join(','),
      '--repeat', String(options.repeat),
      '--max-attempts', String(options.maxAttempts),
      '--output', options.outputPath,
    ], {
      cwd: resolve(options.sourceWorktree, 'apps/api'),
      env: { ...process.env, OPENAI_BASE_URL: options.providerBaseUrl },
      stdio: 'inherit',
    });
    child.once('error', reject);
    child.once('exit', (code) => code === 0
      ? resolvePromise()
      : reject(new Error(`Baseline runner exited with code ${code ?? 'unknown'}`)));
  });
}

function usage(): string {
  return 'Usage: --input <cases.json> --output <new-baseline.jsonl> --source-worktree <path> --expected-commit <sha> --provider-base-url <url> --models <csv> --repeat <n>=3 --max-attempts <n>';
}

if (require.main === module) {
  runAndStampWritingFrameworkBaseline().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
