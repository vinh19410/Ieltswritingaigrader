import type { PdfExportDocument } from '@writebuddy/contracts';
import type { GradingReportBreakdownItem } from '../notification/grading-report-email-template';

/**
 * A Full Test has two sets of criteria, which would be eight tiles in an email, so it reports one
 * band per task instead. A single essay reports its four criterion bands.
 */
export function buildGradingReportEmailBreakdown(
  document: PdfExportDocument,
): GradingReportBreakdownItem[] {
  if (document.mode === 'full-test') {
    return [
      { label: 'Task 1', band: document.task1Band },
      { label: 'Task 2', band: document.task2Band },
    ].filter((item): item is GradingReportBreakdownItem => typeof item.band === 'number');
  }

  const section = document.sections[0];
  return (section?.criteria ?? []).map((criterion) => ({
    label: criterion.label,
    band: criterion.band,
  }));
}
