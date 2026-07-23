import { loadWritingFrameworkEvalCases } from './load-grading-eval-cases';
import { readGradingEvalOutputRows } from './write-grading-eval-output';
import { computeWritingFrameworkGates } from './writing-framework-metrics';
import {
  createEvalArtifactHash,
  createFrameworkGradingCaseSetHash,
} from './eval-artifact-identity';

export async function assertWritingFrameworkGates(rawArgs: string[] = process.argv.slice(2)): Promise<void> {
  const inputIndex = rawArgs.indexOf('--input');
  const runsIndex = rawArgs.indexOf('--runs');
  const baselineRunsIndex = rawArgs.indexOf('--baseline-runs');
  const baselineCommitIndex = rawArgs.indexOf('--baseline-commit');
  const repeatIndex = rawArgs.indexOf('--repeat');
  const inputPath = inputIndex >= 0 ? rawArgs[inputIndex + 1] : undefined;
  const runsPath = runsIndex >= 0 ? rawArgs[runsIndex + 1] : undefined;
  const baselineRunsPath = baselineRunsIndex >= 0 ? rawArgs[baselineRunsIndex + 1] : undefined;
  const baselineSourceCommit = baselineCommitIndex >= 0 ? rawArgs[baselineCommitIndex + 1] : undefined;
  const expectedRepeats = repeatIndex >= 0 ? Number(rawArgs[repeatIndex + 1]) : 3;
  if (!inputPath || !runsPath || !baselineRunsPath || !baselineSourceCommit || !Number.isInteger(expectedRepeats) || expectedRepeats < 3) {
    throw new Error('Usage: --input <cases.json> --runs <output.jsonl> --baseline-runs <baseline.jsonl> --baseline-commit <sha> [--repeat <n>=3+]');
  }

  const cases = await loadWritingFrameworkEvalCases(inputPath);

  const result = computeWritingFrameworkGates({
    baselineArtifactHash: await createEvalArtifactHash(baselineRunsPath),
    baselineSourceCommit,
    baselineRows: await readGradingEvalOutputRows(baselineRunsPath),
    caseSetHash: createFrameworkGradingCaseSetHash(cases),
    cases,
    rows: await readGradingEvalOutputRows(runsPath),
    expectedRepeats,
  });
  console.log(JSON.stringify(result, null, 2));
  if (!result.passed) process.exitCode = 1;
}

if (require.main === module) {
  assertWritingFrameworkGates().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  });
}
