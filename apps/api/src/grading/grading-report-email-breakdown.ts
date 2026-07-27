import type { GradingReportBreakdownItem } from '../notification/grading-report-email-template';

/** Per-criterion bands for a single essay, taken straight from the grading result. */
export interface SingleGradingBreakdownInput {
  mode: 'single';
  taskResponseBand: number;
  coherenceCohesionBand: number;
  lexicalResourceBand: number;
  grammaticalRangeBand: number;
}

/** One band per task for a Full Test; a null band (skipped/no-response task) is dropped. */
export interface FullTestGradingBreakdownInput {
  mode: 'full-test';
  task1Band: number | null;
  task2Band: number | null;
}

export type GradingBreakdownInput = SingleGradingBreakdownInput | FullTestGradingBreakdownInput;

/**
 * A Full Test has two sets of criteria, which would be eight tiles in an email, so it reports one
 * band per task instead. A single essay reports its four criterion bands.
 */
export function buildGradingReportEmailBreakdown(
  input: GradingBreakdownInput,
): GradingReportBreakdownItem[] {
  if (input.mode === 'full-test') {
    return [
      { label: 'Task 1', band: input.task1Band },
      { label: 'Task 2', band: input.task2Band },
    ].filter((item): item is GradingReportBreakdownItem => typeof item.band === 'number');
  }

  return [
    { label: 'Task Response', band: input.taskResponseBand },
    { label: 'Coherence & Cohesion', band: input.coherenceCohesionBand },
    { label: 'Lexical Resource', band: input.lexicalResourceBand },
    { label: 'Grammatical Range & Accuracy', band: input.grammaticalRangeBand },
  ];
}
