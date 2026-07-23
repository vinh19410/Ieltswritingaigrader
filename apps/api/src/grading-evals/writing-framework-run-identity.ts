import type { GradingEvalCase, GradingEvalOutputRow, WritingFrameworkEvalCase } from './grading-eval-contracts';
import { createEvalConfigHash } from './eval-artifact-identity';

export function validateWritingFrameworkRunIdentity(options: {
  baselineArtifactHash: string;
  baselineSourceCommit: string;
  baselineRows: GradingEvalOutputRow[];
  caseSetHash: string;
  cases: WritingFrameworkEvalCase[];
  repeats: number;
  rows: GradingEvalOutputRow[];
}): string[] {
  const failures: string[] = [];
  const gradingCases = options.cases.filter(isGradingCase);
  const models = unique(options.baselineRows.map((row) => row.metadata.model));

  if (options.cases.length === 0) failures.push('eval fixture contains no framework cases');
  if (gradingCases.length === 0) failures.push('eval fixture contains no grading baseline cases');
  if (options.rows.length === 0) failures.push('candidate run contains no rows');
  if (options.baselineRows.length === 0) failures.push('baseline run contains no rows');
  if (models.length === 0) failures.push('baseline run contains no models');

  const candidateModels = unique(options.rows.map((row) => row.metadata.model));
  if (!sameValues(models, candidateModels)) failures.push('candidate models do not match baseline models');

  validateExactMatrix(options.cases, options.rows, models, options.repeats, 'candidate', failures);
  validateExactMatrix(gradingCases, options.baselineRows, models, options.repeats, 'baseline', failures);
  validateBaselineRows(options.baselineRows, failures);
  validateBaselineProvenance(options, failures);
  validateCandidateIdentity(options, failures);

  return failures;
}

function validateBaselineProvenance(
  options: Parameters<typeof validateWritingFrameworkRunIdentity>[0],
  failures: string[],
): void {
  const commits = unique(options.baselineRows.map((row) => row.metadata.sourceCommit).filter(isString));
  const trees = unique(options.baselineRows.map((row) => row.metadata.sourceTreeHash).filter(isString));
  const caseSets = unique(options.baselineRows.map((row) => row.metadata.caseSetHash).filter(isString));
  const maxAttempts = uniqueNumbers(options.baselineRows.map((row) => row.metadata.sourceMaxAttempts));
  const maxCompletionTokens = uniqueNumbers(
    options.baselineRows.map((row) => row.metadata.sourceMaxCompletionTokens),
  );
  const runConfigHashes = unique(
    options.baselineRows.map((row) => row.metadata.sourceRunConfigHash).filter(isString),
  );
  const providerConfigHashes = unique(
    options.baselineRows.map((row) => row.metadata.sourceProviderConfigHash).filter(isString),
  );
  if (commits.length !== 1 || commits[0] !== options.baselineSourceCommit) {
    failures.push('baseline source commit identity mismatch');
  }
  if (trees.length !== 1) failures.push('baseline source tree identity missing or inconsistent');
  if (caseSets.length !== 1 || caseSets[0] !== options.caseSetHash) {
    failures.push('baseline grading case-set identity mismatch');
  }
  if (maxAttempts.length !== 1 || maxCompletionTokens.length !== 1 || runConfigHashes.length !== 1 ||
    providerConfigHashes.length !== 1) {
    failures.push('baseline generation config provenance missing or inconsistent');
  } else {
    const expectedRunConfigHash = createEvalConfigHash({
      maxAttempts: maxAttempts[0],
      maxCompletionTokens: maxCompletionTokens[0],
      models: unique(options.baselineRows.map((row) => row.metadata.model)),
      repeat: options.repeats,
      responseFormat: 'json_object',
      surface: 'grading',
    });
    if (runConfigHashes[0] !== expectedRunConfigHash) {
      failures.push('baseline generation config provenance mismatch');
    }
  }
  for (const row of options.baselineRows) {
    if (!row.metadata.sourceCommit || !row.metadata.sourceTreeHash || !row.metadata.caseSetHash ||
      !row.metadata.sourceMaxAttempts || !row.metadata.sourceMaxCompletionTokens ||
      !row.metadata.sourceProviderConfigHash || !row.metadata.sourceRunConfigHash) {
      failures.push(`${row.metadata.caseId}: baseline provenance metadata missing`);
    }
    if (row.metadata.baselineArtifactHash) {
      failures.push(`${row.metadata.caseId}: baseline row must not carry candidate baselineArtifactHash`);
    }
    if (row.metadata.candidateCommit || row.metadata.candidateTreeHash) {
      failures.push(`${row.metadata.caseId}: baseline row must not carry candidate commit/tree identity`);
    }
    // Stamp fields alone are not enough: runner-written hashes must match them.
    if (providerConfigHashes.length === 1 &&
      row.metadata.providerConfigHash !== providerConfigHashes[0]) {
      failures.push(
        `${row.metadata.caseId}: baseline runner providerConfigHash does not match stamped source provider`,
      );
    }
    if (maxAttempts.length === 1 && maxCompletionTokens.length === 1) {
      const expectedGenerationConfigHash = createEvalConfigHash({
        maxAttempts: maxAttempts[0],
        maxCompletionTokens: maxCompletionTokens[0],
        model: row.metadata.model,
        responseFormat: 'json_object',
        surface: 'grading',
      });
      if (row.metadata.generationConfigHash !== expectedGenerationConfigHash) {
        failures.push(
          `${row.metadata.caseId}: baseline runner generationConfigHash does not match stamped source config`,
        );
      }
    }
  }
}

function validateBaselineRows(rows: GradingEvalOutputRow[], failures: string[]): void {
  for (const row of rows) {
    if (!row.metadata.parseSuccess || !row.metadata.schemaSuccess || !row.parsedOutput) {
      failures.push(
        `${row.metadata.caseId}#${row.metadata.model}#${row.metadata.repeatIndex}: baseline provider/parse/schema failure`,
      );
    }
    if (row.metadata.finishReason !== 'stop') {
      failures.push(
        `${row.metadata.caseId}#${row.metadata.model}#${row.metadata.repeatIndex}: baseline generation did not finish normally`,
      );
    }
  }
}

function validateExactMatrix(
  cases: Array<{ id: string }>,
  rows: GradingEvalOutputRow[],
  models: string[],
  repeats: number,
  label: string,
  failures: string[],
): void {
  const expectedKeys = new Set<string>();
  for (const evalCase of cases) {
    for (const model of models) {
      for (let repeatIndex = 0; repeatIndex < repeats; repeatIndex += 1) {
        expectedKeys.add(`${evalCase.id}\u0000${model}\u0000${repeatIndex}`);
      }
    }
  }

  const actualCounts = new Map<string, number>();
  rows.forEach((row) => {
    const key = `${row.metadata.caseId}\u0000${row.metadata.model}\u0000${row.metadata.repeatIndex}`;
    actualCounts.set(key, (actualCounts.get(key) ?? 0) + 1);
  });
  expectedKeys.forEach((key) => {
    const count = actualCounts.get(key) ?? 0;
    if (count !== 1) failures.push(`${label} matrix entry ${printKey(key)} has ${count} rows`);
  });
  actualCounts.forEach((_count, key) => {
    if (!expectedKeys.has(key)) failures.push(`${label} matrix contains unexpected entry ${printKey(key)}`);
  });
}

function validateCandidateIdentity(
  options: Parameters<typeof validateWritingFrameworkRunIdentity>[0],
  failures: string[],
): void {
  const versions = unique(options.rows.map((row) => row.metadata.frameworkVersion).filter(isString));
  const baselineMaxAttempts = uniqueNumbers(
    options.baselineRows.map((row) => row.metadata.sourceMaxAttempts),
  );
  const baselineMaxCompletionTokens = uniqueNumbers(
    options.baselineRows.map((row) => row.metadata.sourceMaxCompletionTokens),
  );
  const baselineProviderConfigHashes = unique(
    options.baselineRows.map((row) => row.metadata.sourceProviderConfigHash).filter(isString),
  );
  const baselineTrees = unique(
    options.baselineRows.map((row) => row.metadata.sourceTreeHash).filter(isString),
  );
  const candidateCommits = unique(
    options.rows.map((row) => row.metadata.candidateCommit).filter(isString),
  );
  const candidateTrees = unique(
    options.rows.map((row) => row.metadata.candidateTreeHash).filter(isString),
  );
  if (versions.length !== 1) failures.push('candidate rows must share exactly one frameworkVersion');
  if (candidateCommits.length !== 1) {
    failures.push('candidate commit identity missing or inconsistent');
  } else if (candidateCommits[0] === options.baselineSourceCommit) {
    failures.push('candidate commit must differ from baseline source commit');
  }
  if (candidateTrees.length !== 1) {
    failures.push('candidate tree identity missing or inconsistent');
  } else if (baselineTrees.length === 1 && candidateTrees[0] === baselineTrees[0]) {
    failures.push('candidate tree must differ from baseline source tree');
  }

  for (const row of options.rows) {
    if (row.metadata.baselineArtifactHash !== options.baselineArtifactHash) {
      failures.push(`${row.metadata.caseId}: baseline artifact identity mismatch`);
    }
    if (!row.metadata.promptHash) failures.push(`${row.metadata.caseId}: promptHash missing`);
    if (!row.metadata.generationConfigHash) failures.push(`${row.metadata.caseId}: generationConfigHash missing`);
    if (!row.metadata.candidateCommit) {
      failures.push(`${row.metadata.caseId}: candidateCommit missing`);
    }
    if (!row.metadata.candidateTreeHash) {
      failures.push(`${row.metadata.caseId}: candidateTreeHash missing`);
    }
    if (row.metadata.sourceCommit || row.metadata.sourceTreeHash || row.metadata.sourceRunConfigHash) {
      failures.push(`${row.metadata.caseId}: candidate row must not carry baseline source provenance`);
    }
    if (baselineProviderConfigHashes.length === 1 &&
      row.metadata.providerConfigHash !== baselineProviderConfigHashes[0]) {
      failures.push(`${row.metadata.caseId}: candidate provider config does not match baseline provider config`);
    }
    if (row.metadata.schemaSuccess && !row.metadata.judgeConfigHash) {
      failures.push(`${row.metadata.caseId}: judgeConfigHash missing`);
    }
    if (row.metadata.finishReason !== 'stop') {
      failures.push(`${row.metadata.caseId}: candidate generation did not finish normally`);
    }
    if (row.metadata.schemaSuccess && row.metadata.judgeFinishReason !== 'stop') {
      failures.push(`${row.metadata.caseId}: candidate judge did not finish normally`);
    }
    if ((row.metadata.surface === undefined || row.metadata.surface === 'grading') &&
      baselineMaxAttempts.length === 1 && baselineMaxCompletionTokens.length === 1) {
      const expectedGenerationConfigHash = createEvalConfigHash({
        maxAttempts: baselineMaxAttempts[0],
        maxCompletionTokens: baselineMaxCompletionTokens[0],
        model: row.metadata.model,
        responseFormat: 'json_object',
        surface: 'grading',
      });
      if (row.metadata.generationConfigHash !== expectedGenerationConfigHash) {
        failures.push(`${row.metadata.caseId}: candidate grading config does not match baseline config`);
      }
    }
  }

  validateStableField(options.rows, 'promptHash', (row) => `${row.metadata.caseId}\u0000${row.metadata.model}`, failures);
  validateStableField(
    options.rows,
    'generationConfigHash',
    (row) => `${row.metadata.surface ?? 'grading'}\u0000${row.metadata.model}`,
    failures,
  );
  validateStableField(options.rows, 'judgeConfigHash', (row) => row.metadata.model, failures, true);
  validateStableField(options.rows, 'providerConfigHash', () => 'provider', failures);
}

function validateStableField(
  rows: GradingEvalOutputRow[],
  field: 'promptHash' | 'generationConfigHash' | 'judgeConfigHash' | 'providerConfigHash',
  groupKey: (row: GradingEvalOutputRow) => string,
  failures: string[],
  ignoreMissing = false,
): void {
  const values = new Map<string, Set<string>>();
  rows.forEach((row) => {
    const value = row.metadata[field];
    if (!value && ignoreMissing) return;
    const key = groupKey(row);
    values.set(key, new Set([...(values.get(key) ?? []), value ?? '<missing>']));
  });
  values.forEach((groupValues, key) => {
    if (groupValues.size !== 1) failures.push(`${field} changes across repeats for ${printKey(key)}`);
  });
}

function isGradingCase(evalCase: WritingFrameworkEvalCase): evalCase is GradingEvalCase {
  return evalCase.surface === undefined || evalCase.surface === 'grading';
}

function unique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

function sameValues(left: string[], right: string[]): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

function isString(value: string | undefined): value is string {
  return typeof value === 'string';
}

function uniqueNumbers(values: Array<number | undefined>): number[] {
  return [...new Set(values.filter((value): value is number => typeof value === 'number'))]
    .sort((left, right) => left - right);
}

function printKey(value: string): string {
  return value.replaceAll('\u0000', '#');
}
