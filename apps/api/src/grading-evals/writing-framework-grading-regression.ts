import { computeGradingEvalMetrics, type GradingEvalModelMetrics } from './grading-eval-metrics';
import type { GradingEvalCase, GradingEvalOutputRow, WritingFrameworkEvalCase } from './grading-eval-contracts';

export function compareWritingFrameworkGradingRegression(options: {
  baselineRows: GradingEvalOutputRow[];
  cases: WritingFrameworkEvalCase[];
  candidateRows: GradingEvalOutputRow[];
}): string[] {
  const cases = options.cases.filter(isGradingCase);
  const caseIds = new Set(cases.map((evalCase) => evalCase.id));
  const baseline = computeGradingEvalMetrics({
    allowUnknownCost: true,
    cases,
    rows: options.baselineRows.filter((row) => caseIds.has(row.metadata.caseId)),
  }).metrics;
  const candidate = computeGradingEvalMetrics({
    allowUnknownCost: true,
    cases,
    rows: options.candidateRows.filter((row) => caseIds.has(row.metadata.caseId)),
  }).metrics;
  const candidateByModel = new Map(candidate.map((metric) => [metric.model, metric]));
  const failures: string[] = [];

  for (const baselineMetric of baseline) {
    const candidateMetric = candidateByModel.get(baselineMetric.model);
    if (!candidateMetric) {
      failures.push(`${baselineMetric.model}: candidate grading metrics missing`);
      continue;
    }
    compareLowerIsBetter('overall MAE', baselineMetric.overallMae, candidateMetric.overallMae, failures, baselineMetric.model);
    compareLowerIsBetter('task response MAE', baselineMetric.taskResponseMae, candidateMetric.taskResponseMae, failures, baselineMetric.model);
    compareLowerIsBetter('max overall swing', baselineMetric.maxOverallSwing, candidateMetric.maxOverallSwing, failures, baselineMetric.model);
    compareHigherIsBetter('exact overall rate', baselineMetric.exactOverallRate, candidateMetric.exactOverallRate, failures, baselineMetric.model);
    compareHigherIsBetter(
      'within-half overall rate',
      baselineMetric.withinHalfOverallRate,
      candidateMetric.withinHalfOverallRate,
      failures,
      baselineMetric.model,
    );
  }
  return failures;
}

function compareLowerIsBetter(
  label: string,
  baseline: number | null,
  candidate: number | null,
  failures: string[],
  model: string,
): void {
  if (baseline === null || candidate === null) {
    failures.push(`${model}: ${label} missing`);
  } else if (candidate > baseline + Number.EPSILON) {
    failures.push(`${model}: ${label} regressed from ${baseline} to ${candidate}`);
  }
}

function compareHigherIsBetter(
  label: keyof Pick<GradingEvalModelMetrics, 'exactOverallRate' | 'withinHalfOverallRate'> | string,
  baseline: number,
  candidate: number,
  failures: string[],
  model: string,
): void {
  if (candidate + Number.EPSILON < baseline) {
    failures.push(`${model}: ${label} regressed from ${baseline} to ${candidate}`);
  }
}

function isGradingCase(evalCase: WritingFrameworkEvalCase): evalCase is GradingEvalCase {
  return evalCase.surface === undefined || evalCase.surface === 'grading';
}
