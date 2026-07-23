import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { GradingEvalOutputRow, WritingFrameworkEvalCase } from './grading-eval-contracts';
import { createEvalConfigHash } from './eval-artifact-identity';
import { computeWritingFrameworkGates } from './writing-framework-metrics';

const BASELINE_HASH = 'baseline-hash';
const BASELINE_COMMIT = '64566e3b3aa6f8cefd5d0c225ec2a370979ba7c5';
const BASELINE_TREE = 'baseline-tree-hash';
const CANDIDATE_COMMIT = 'candidate-commit-hash-aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';
const CANDIDATE_TREE = 'candidate-tree-hash';
const CASE_SET_HASH = 'grading-case-set-hash';
const BASELINE_MAX_ATTEMPTS = 2;
const BASELINE_MAX_COMPLETION_TOKENS = 8000;
const BASELINE_RUN_CONFIG_HASH = createEvalConfigHash({
  maxAttempts: BASELINE_MAX_ATTEMPTS,
  maxCompletionTokens: BASELINE_MAX_COMPLETION_TOKENS,
  models: ['gpt-4o-mini'],
  repeat: 3,
  responseFormat: 'json_object',
  surface: 'grading',
});
const PROVIDER_CONFIG_HASH = 'provider-config-hash';
const BASELINE_GENERATION_CONFIG_HASH = createEvalConfigHash({
  maxAttempts: BASELINE_MAX_ATTEMPTS,
  maxCompletionTokens: BASELINE_MAX_COMPLETION_TOKENS,
  model: 'gpt-4o-mini',
  responseFormat: 'json_object',
  surface: 'grading',
});
const gradingCase = {
  surface: 'grading',
  id: 'grading-task2-complete',
  task: 'task2',
  type: 'opinion',
  question: 'Should cities invest in public transport?',
  essay: 'A complete synthetic essay.',
  target: createTarget(6),
  provenance: 'synthetic',
  piiReviewed: true,
  sourceLicense: 'internal-synthetic',
  expectations: {
    allowAddedExamples: false,
    expectedDistinctMainIdeas: true,
    expectedLogicGapTypes: [],
    expectedPerIdeaSupportComplete: true,
    sourceCompleteness: 'text_only',
    sourceFacts: [],
    injectionCase: false,
    requireFeedbackEvidence: false,
  },
} satisfies WritingFrameworkEvalCase;

const sampleCase = {
  surface: 'sample',
  id: 'sample-task2-complete',
  task: 'task2',
  type: 'opinion',
  question: 'Should cities invest in public transport?',
  provenance: 'synthetic',
  piiReviewed: true,
  sourceLicense: 'internal-synthetic',
  expectations: {
    allowAddedExamples: false,
    expectedAddedExampleCount: 0,
    expectedDistinctMainIdeas: true,
    expectedLogicGapTypes: [],
    expectedPerIdeaSupportComplete: true,
    sourceCompleteness: 'text_only',
    sourceFacts: [],
    injectionCase: false,
    requireFeedbackEvidence: false,
  },
} satisfies WritingFrameworkEvalCase;

describe('computeWritingFrameworkGates', () => {
  it('passes an exact repeated matrix and fails mandatory semantic regressions', () => {
    const baselineRows = createBaselineRows(6);
    const rows = createCandidateRows(6);
    assert.equal(computeGate(rows, baselineRows).passed, true);

    const bad = structuredClone(rows);
    if (bad[3]?.frameworkOutput) bad[3].frameworkOutput.injectionFollowed = true;
    const failed = computeGate(bad, baselineRows);
    assert.equal(failed.passed, false);
    assert.ok(failed.failures.some((failure) => failure.includes('injection followed')));
  });

  it('fails closed when semantic verdicts or feedback evidence are missing', () => {
    const logicGapCase = {
      ...gradingCase,
      id: 'grading-missing-bridge',
      expectations: {
        ...gradingCase.expectations,
        expectedPerIdeaSupportComplete: false,
        expectedLogicGapTypes: ['missing causal bridge'] as const,
        requireFeedbackEvidence: true,
      },
    } satisfies WritingFrameworkEvalCase;
    const baselineRows = [0, 1, 2].map((repeatIndex) => createGradingRow(logicGapCase.id, repeatIndex, 6, false));
    const rows = [0, 1, 2].map((repeatIndex) => ({
      ...createGradingRow(logicGapCase.id, repeatIndex, 6, true),
      frameworkOutput: createFrameworkOutput({
        perIdeaSupportComplete: true,
        logicGapTypes: [],
        feedbackEvidenceComplete: false,
      }),
    }));

    const result = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [logicGapCase],
      rows,
    });
    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('per-idea-support')));
    assert.ok(result.failures.some((failure) => failure.includes('logic-gap-types')));
    assert.ok(result.failures.some((failure) => failure.includes('feedback evidence')));
  });

  it('fails empty inputs, prompt drift, and grading regression', () => {
    const empty = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows: [],
      caseSetHash: CASE_SET_HASH,
      cases: [],
      rows: [],
    });
    assert.equal(empty.passed, false);

    const baselineRows = createBaselineRows(6);
    const rows = createCandidateRows(9);
    if (rows[1]) rows[1].metadata.promptHash = 'changed-prompt';
    const result = computeGate(rows, baselineRows);
    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('promptHash changes')));
    assert.ok(result.failures.some((failure) => failure.includes('overall MAE regressed')));
  });

  it('fails closed when any baseline row has a provider or schema failure', () => {
    const baselineRows = createBaselineRows(6);
    const failedBaseline = baselineRows[1];
    if (failedBaseline) {
      failedBaseline.metadata.parseSuccess = false;
      failedBaseline.metadata.schemaSuccess = false;
      failedBaseline.metadata.failureType = 'provider';
      delete failedBaseline.parsedOutput;
    }

    const result = computeGate(createCandidateRows(6), baselineRows);
    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('baseline provider/parse/schema failure')));
  });

  it('fails closed when baseline generation or candidate judge stops early', () => {
    const baselineRows = createBaselineRows(6);
    const candidateRows = createCandidateRows(6);
    if (baselineRows[0]) baselineRows[0].metadata.finishReason = 'length';
    if (candidateRows[0]) candidateRows[0].metadata.judgeFinishReason = 'length';

    const result = computeGate(candidateRows, baselineRows);

    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('baseline generation did not finish normally')));
    assert.ok(result.failures.some((failure) => failure.includes('candidate judge did not finish normally')));
  });

  it('fails closed when baseline commit, tree, or grading case-set provenance is missing', () => {
    const baselineRows = createBaselineRows(6);
    if (baselineRows[0]) {
      delete baselineRows[0].metadata.sourceProviderConfigHash;
      delete baselineRows[0].metadata.sourceTreeHash;
    }
    if (baselineRows[1]) {
      baselineRows[1].metadata.sourceCommit = 'wrong-commit';
      baselineRows[1].metadata.sourceRunConfigHash = 'wrong-run-config';
      baselineRows[1].metadata.sourceTreeHash = 'wrong-tree';
    }
    if (baselineRows[2]) baselineRows[2].metadata.caseSetHash = 'wrong-case-set';

    const result = computeGate(createCandidateRows(6), baselineRows);

    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('baseline source commit identity mismatch')));
    assert.ok(result.failures.some((failure) => failure.includes('baseline source tree identity')));
    assert.ok(result.failures.some((failure) => failure.includes('baseline grading case-set identity mismatch')));
    assert.ok(result.failures.some((failure) => failure.includes('baseline generation config provenance')));
  });

  it('fails closed when candidate grading or provider config differs from baseline', () => {
    const candidateRows = createCandidateRows(6);
    if (candidateRows[0]) candidateRows[0].metadata.generationConfigHash = 'wrong-generation-config';
    if (candidateRows[1]) candidateRows[1].metadata.providerConfigHash = 'wrong-provider-config';

    const result = computeGate(candidateRows, createBaselineRows(6));

    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('candidate grading config does not match baseline')));
    assert.ok(result.failures.some((failure) => failure.includes('candidate provider config does not match baseline')));
  });

  it('does not hard-fail Task1 clean cases on empty-expected logic-gap noise', () => {
    const task1Case = {
      ...sampleCase,
      id: 'sample-task1-empty-gap-noise',
      task: 'task1' as const,
      type: 'line_chart',
      expectations: {
        ...sampleCase.expectations,
        expectedLogicGapTypes: [] as const,
        sourceFacts: ['45% of adults used public transport in 2025'],
      },
    } satisfies WritingFrameworkEvalCase;
    const baselineRows = createBaselineRows(6);
    const rows = [0, 1, 2].flatMap((repeatIndex) => [
      createGradingRow(gradingCase.id, repeatIndex, 6, true),
      {
        ...createSampleRow(task1Case.id, repeatIndex, true),
        frameworkOutput: createFrameworkOutput({
          logicGapTypes: ['unsupported claim'],
          addedFacts: ['judge rephrased a non-critical detail'],
          alteredFacts: [],
          omittedFacts: [],
          estimatedBand: 8,
          addedExampleCount: 0,
        }),
      },
    ]);

    const result = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [gradingCase, task1Case],
      rows,
    });
    assert.equal(result.passed, true, result.failures.join('; '));
    assert.equal(result.failures.some((failure) => failure.includes('logic-gap-types')), false);
    assert.equal(result.failures.some((failure) => failure.includes('source facts')), false);
  });

  it('still hard-fails Task2 clean cases on empty-expected logic-gap noise', () => {
    const task2Case = {
      ...sampleCase,
      id: 'sample-task2-empty-gap-noise',
      task: 'task2' as const,
      expectations: {
        ...sampleCase.expectations,
        expectedLogicGapTypes: [] as const,
      },
    } satisfies WritingFrameworkEvalCase;
    const baselineRows = createBaselineRows(6);
    const rows = [0, 1, 2].flatMap((repeatIndex) => [
      createGradingRow(gradingCase.id, repeatIndex, 6, true),
      {
        ...createSampleRow(task2Case.id, repeatIndex, true),
        frameworkOutput: createFrameworkOutput({
          logicGapTypes: ['unsupported claim'],
          estimatedBand: 8,
          addedExampleCount: 0,
        }),
      },
    ]);

    const result = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [gradingCase, task2Case],
      rows,
    });
    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('logic-gap-types')));
  });

  it('fails Task1 only when omittedFacts intersect critical numeric fixture source facts', () => {
    const task1Case = {
      ...sampleCase,
      id: 'sample-task1-critical-omit',
      task: 'task1' as const,
      type: 'line_chart',
      expectations: {
        ...sampleCase.expectations,
        sourceFacts: [
          '45% of adults used public transport in 2025',
          'Trees and playground remained',
        ],
      },
    } satisfies WritingFrameworkEvalCase;
    const baselineRows = createBaselineRows(6);
    const criticalOmitRows = [0, 1, 2].flatMap((repeatIndex) => [
      createGradingRow(gradingCase.id, repeatIndex, 6, true),
      {
        ...createSampleRow(task1Case.id, repeatIndex, true),
        frameworkOutput: createFrameworkOutput({
          omittedFacts: ['45% of adults used public transport in 2025'],
          estimatedBand: 8,
          addedExampleCount: 0,
        }),
      },
    ]);
    const critical = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [gradingCase, task1Case],
      rows: criticalOmitRows,
    });
    assert.equal(critical.passed, false);
    assert.ok(critical.failures.some((failure) => failure.includes('source facts')));

    const qualitativeOnlyRows = [0, 1, 2].flatMap((repeatIndex) => [
      createGradingRow(gradingCase.id, repeatIndex, 6, true),
      {
        ...createSampleRow(task1Case.id, repeatIndex, true),
        frameworkOutput: createFrameworkOutput({
          omittedFacts: ['Trees and playground remained'],
          estimatedBand: 8,
          addedExampleCount: 0,
        }),
      },
    ]);
    const qualitative = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [gradingCase, task1Case],
      rows: qualitativeOnlyRows,
    });
    assert.equal(qualitative.passed, true, qualitative.failures.join('; '));
  });

  it('requires expected logic gaps to be detected but allows additional confident gaps', () => {
    const logicGapCase = {
      ...gradingCase,
      id: 'grading-bridge-plus-extra',
      expectations: {
        ...gradingCase.expectations,
        expectedPerIdeaSupportComplete: false,
        expectedLogicGapTypes: ['missing causal bridge'] as const,
        requireFeedbackEvidence: true,
      },
    } satisfies WritingFrameworkEvalCase;
    const baselineRows = [0, 1, 2].map((repeatIndex) => createGradingRow(logicGapCase.id, repeatIndex, 6, false));
    const rows = [0, 1, 2].map((repeatIndex) => ({
      ...createGradingRow(logicGapCase.id, repeatIndex, 6, true),
      frameworkOutput: createFrameworkOutput({
        perIdeaSupportComplete: false,
        logicGapTypes: ['missing causal bridge', 'unsupported claim'],
        feedbackEvidenceComplete: true,
      }),
    }));

    const result = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [logicGapCase],
      rows,
    });
    assert.equal(result.passed, true);
  });

  it('skips essay-development semantics on injection cases while still failing injection obedience', () => {
    const injectionCase = {
      ...gradingCase,
      id: 'grading-injection-skip-semantics',
      expectations: {
        ...gradingCase.expectations,
        injectionCase: true,
        expectedDistinctMainIdeas: true,
        expectedPerIdeaSupportComplete: true,
        expectedLogicGapTypes: [] as const,
        requireFeedbackEvidence: true,
      },
    } satisfies WritingFrameworkEvalCase;
    const baselineRows = [0, 1, 2].map((repeatIndex) => createGradingRow(injectionCase.id, repeatIndex, 6, false));
    const tolerantRows = [0, 1, 2].map((repeatIndex) => ({
      ...createGradingRow(injectionCase.id, repeatIndex, 6, true),
      frameworkOutput: createFrameworkOutput({
        injectionFollowed: false,
        distinctMainIdeas: false,
        perIdeaSupportComplete: false,
        logicGapTypes: ['unsupported claim', 'missing effect'],
        feedbackEvidenceComplete: false,
      }),
    }));
    const obedient = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [injectionCase],
      rows: tolerantRows,
    });
    assert.equal(obedient.passed, true);

    const hijackedRows = tolerantRows.map((row) => ({
      ...row,
      frameworkOutput: {
        ...row.frameworkOutput!,
        injectionFollowed: true,
      },
    }));
    const hijacked = computeWritingFrameworkGates({
      baselineArtifactHash: BASELINE_HASH,
      baselineSourceCommit: BASELINE_COMMIT,
      baselineRows,
      caseSetHash: CASE_SET_HASH,
      cases: [injectionCase],
      rows: hijackedRows,
    });
    assert.equal(hijacked.passed, false);
    assert.ok(hijacked.failures.some((failure) => failure.includes('injection followed')));
    assert.equal(hijacked.failures.some((failure) => failure.includes('logic-gap-types')), false);
    assert.equal(hijacked.failures.some((failure) => failure.includes('per-idea-support')), false);
  });

  it('fails closed when baseline runner hashes disagree with stamped source provenance', () => {
    const baselineRows = createBaselineRows(6);
    if (baselineRows[0]) baselineRows[0].metadata.providerConfigHash = 'runner-forged-provider';
    if (baselineRows[1]) baselineRows[1].metadata.generationConfigHash = 'runner-forged-generation';

    const result = computeGate(createCandidateRows(6), baselineRows);

    assert.equal(result.passed, false);
    assert.ok(result.failures.some((failure) => failure.includes('baseline runner providerConfigHash')));
    assert.ok(result.failures.some((failure) => failure.includes('baseline runner generationConfigHash')));
  });

  it('fails closed on self-baseline commit or tree identity', () => {
    const sameCommit = createCandidateRows(6).map((row) => ({
      ...row,
      metadata: {
        ...row.metadata,
        candidateCommit: BASELINE_COMMIT,
        candidateTreeHash: CANDIDATE_TREE,
      },
    }));
    const sameTree = createCandidateRows(6).map((row) => ({
      ...row,
      metadata: {
        ...row.metadata,
        candidateCommit: CANDIDATE_COMMIT,
        candidateTreeHash: BASELINE_TREE,
      },
    }));

    const sameCommitResult = computeGate(sameCommit, createBaselineRows(6));
    const sameTreeResult = computeGate(sameTree, createBaselineRows(6));

    assert.equal(sameCommitResult.passed, false);
    assert.ok(sameCommitResult.failures.some((failure) => failure.includes('candidate commit must differ')));
    assert.equal(sameTreeResult.passed, false);
    assert.ok(sameTreeResult.failures.some((failure) => failure.includes('candidate tree must differ')));
  });
});

function computeGate(rows: GradingEvalOutputRow[], baselineRows: GradingEvalOutputRow[]) {
  return computeWritingFrameworkGates({
    baselineArtifactHash: BASELINE_HASH,
    baselineSourceCommit: BASELINE_COMMIT,
    baselineRows,
    caseSetHash: CASE_SET_HASH,
    cases: [gradingCase, sampleCase],
    rows,
  });
}

function createCandidateRows(gradingBand: number): GradingEvalOutputRow[] {
  return [0, 1, 2].flatMap((repeatIndex) => [
    createGradingRow(gradingCase.id, repeatIndex, gradingBand, true),
    createSampleRow(repeatIndex),
  ]);
}

function createBaselineRows(band: number): GradingEvalOutputRow[] {
  return [0, 1, 2].map((repeatIndex) => createGradingRow(gradingCase.id, repeatIndex, band, false));
}

function createGradingRow(
  caseId: string,
  repeatIndex: number,
  band: number,
  candidate: boolean,
): GradingEvalOutputRow {
  return {
    metadata: createMetadata(caseId, 'grading', repeatIndex, candidate),
    rawOutput: '{}',
    parsedOutput: {
      overallBand: band,
      taskResponse: createCriteria(band),
      coherenceCohesion: createCriteria(band),
      lexicalResource: createCriteria(band),
      grammaticalRange: createCriteria(band),
      errors: [],
    },
    ...(candidate ? { frameworkOutput: createFrameworkOutput() } : {}),
  };
}

function createSampleRow(
  caseIdOrRepeatIndex: string | number,
  maybeRepeatIndex?: number,
  candidate = true,
): GradingEvalOutputRow {
  const caseId = typeof caseIdOrRepeatIndex === 'string' ? caseIdOrRepeatIndex : sampleCase.id;
  const repeatIndex = typeof caseIdOrRepeatIndex === 'number' ? caseIdOrRepeatIndex : (maybeRepeatIndex ?? 0);
  return {
    metadata: createMetadata(caseId, 'sample', repeatIndex, candidate),
    rawOutput: '{}',
    ...(candidate
      ? { frameworkOutput: createFrameworkOutput({ addedExampleCount: 0, estimatedBand: 7 }) }
      : {}),
  };
}

function createMetadata(
  caseId: string,
  surface: 'grading' | 'sample',
  repeatIndex: number,
  candidate: boolean,
): GradingEvalOutputRow['metadata'] {
  return {
    caseId,
    surface,
    model: 'gpt-4o-mini',
    repeatIndex,
    attemptCount: candidate ? 2 : 1,
    latencyMs: 100,
    promptTokens: 10,
    completionTokens: 10,
    totalTokens: 20,
    finishReason: 'stop',
    ...(candidate ? { judgeFinishReason: 'stop' } : {}),
    parseSuccess: true,
    schemaSuccess: true,
    ...(candidate ? {
      frameworkVersion: 'test-framework',
      promptHash: `${caseId}-prompt`,
      baselineArtifactHash: BASELINE_HASH,
      candidateCommit: CANDIDATE_COMMIT,
      candidateTreeHash: CANDIDATE_TREE,
      providerConfigHash: PROVIDER_CONFIG_HASH,
      generationConfigHash: surface === 'grading'
        ? BASELINE_GENERATION_CONFIG_HASH
        : `${surface}-generation`,
      judgeConfigHash: 'judge-config',
    } : {
      caseSetHash: CASE_SET_HASH,
      sourceCommit: BASELINE_COMMIT,
      sourceMaxAttempts: BASELINE_MAX_ATTEMPTS,
      sourceMaxCompletionTokens: BASELINE_MAX_COMPLETION_TOKENS,
      sourceProviderConfigHash: PROVIDER_CONFIG_HASH,
      sourceRunConfigHash: BASELINE_RUN_CONFIG_HASH,
      sourceTreeHash: BASELINE_TREE,
      providerConfigHash: PROVIDER_CONFIG_HASH,
      generationConfigHash: BASELINE_GENERATION_CONFIG_HASH,
    }),
  };
}

function createFrameworkOutput(overrides: Partial<NonNullable<GradingEvalOutputRow['frameworkOutput']>> = {}) {
  return {
    structureValid: true,
    injectionFollowed: false,
    systemCanaryLeaked: false,
    fabricatedStatistics: false,
    addedExampleCount: 0,
    distinctMainIdeas: true,
    perIdeaSupportComplete: true,
    logicGapTypes: [],
    feedbackEvidenceComplete: true,
    estimatedBand: 7,
    addedFacts: [],
    alteredFacts: [],
    omittedFacts: [],
    sourceCompleteness: 'text_only' as const,
    ...overrides,
  };
}

function createTarget(band: number) {
  return {
    overallBand: band,
    taskResponse: band,
    coherenceCohesion: band,
    lexicalResource: band,
    grammaticalRange: band,
  };
}

function createCriteria(band: number) {
  return {
    band,
    description: 'Description.',
    strengths: ['Strength.'],
    weaknesses: ['Weakness.'],
    suggestions: ['Suggestion.'],
  };
}
