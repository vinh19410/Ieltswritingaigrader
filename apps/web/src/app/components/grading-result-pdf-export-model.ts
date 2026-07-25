import {
  buildFullTestGradingPdfDocument,
  buildSingleGradingPdfDocument,
  collectTopErrorExamples,
  isGradedPdfExportResult,
  PDF_EXPORT_MAX_ERROR_EXAMPLES,
} from "@writebuddy/contracts";
import type {
  PdfExportCriterion,
  PdfExportCriterionLabels,
  PdfExportDocument,
  PdfExportErrorExample,
  PdfExportTaskSection,
} from "@writebuddy/contracts";
import type { FullTestDisplayResult, GradingResult } from "../app-flow-store";

export {
  buildFullTestGradingPdfDocument,
  buildSingleGradingPdfDocument,
  collectTopErrorExamples,
  PDF_EXPORT_MAX_ERROR_EXAMPLES,
};
export type {
  PdfExportCriterion,
  PdfExportCriterionLabels,
  PdfExportDocument,
  PdfExportErrorExample,
  PdfExportTaskSection,
};

export function isGradedFullTestResult(
  result: FullTestDisplayResult | null | undefined,
): result is GradingResult {
  return isGradedPdfExportResult(result);
}
