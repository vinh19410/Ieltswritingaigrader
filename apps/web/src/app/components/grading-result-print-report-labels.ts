/** UI strings for print layout + PDF export (shared to avoid circular imports). */
export type PdfExportUiLabels = {
  overall: string;
  strengths: string;
  improvements: string;
  suggestions: string;
  commonErrors: string;
  correction: string;
  essay: string;
  improvedEssay: string;
  strengthsSummary: string;
  prompt: string;
  wordCount: string;
  task1: string;
  task2: string;
  unavailable: string;
};

export const DEFAULT_PDF_EXPORT_UI_LABELS: PdfExportUiLabels = {
  overall: "Overall Band",
  strengths: "Strengths",
  improvements: "Areas for Improvement",
  suggestions: "Suggestions",
  commonErrors: "Common Errors",
  correction: "Correction",
  essay: "Essay",
  improvedEssay: "Improved Essay",
  strengthsSummary: "Strengths Summary",
  prompt: "Prompt",
  wordCount: "Word count",
  task1: "Task 1",
  task2: "Task 2",
  unavailable: "Unavailable",
};
