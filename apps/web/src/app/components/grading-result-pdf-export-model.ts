import type { CriteriaScore, GrammarError, SuggestionItem, StrengthItem } from "@writebuddy/contracts";
import type {
  FullTestDisplayResult,
  GradingResult,
  QuestionSummary,
} from "../app-flow-store";
import { fullTestOverallBand } from "./full-test-overall-band";
import { getFullTestTaskBand, isNoResponseResult } from "./full-test-result-display";

export const PDF_EXPORT_MAX_ERROR_EXAMPLES = 12;

export type PdfExportCriterion = {
  key: string;
  label: string;
  band: number;
  description: string;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
};

export type PdfExportErrorExample = {
  category: string;
  text: string;
  correction: string;
  explanation: string;
};

export type PdfExportTaskSection = {
  taskKey: "single" | "task1" | "task2";
  taskLabel: string;
  unavailable?: boolean;
  unavailableReason?: string;
  questionTitle?: string;
  questionType?: string;
  prompt?: string;
  overallBand?: number;
  wordCount?: number;
  wordCountWarning?: string;
  criteria: PdfExportCriterion[];
  strengthsSummary?: string[];
  essay?: string;
  topErrors: PdfExportErrorExample[];
  improvedEssay?: string;
};

export type PdfExportDocument = {
  mode: "single" | "full-test";
  brand: string;
  exportedAtIso: string;
  title: string;
  overallBand?: number;
  overallNote?: string;
  task1Band?: number | null;
  task2Band?: number | null;
  sections: PdfExportTaskSection[];
  disclaimer: string;
};

export type PdfExportCriterionLabels = {
  taskResponse: string;
  coherenceCohesion: string;
  lexicalResource: string;
  grammaticalRange: string;
};

const DEFAULT_CRITERION_LABELS: PdfExportCriterionLabels = {
  taskResponse: "Task Response",
  coherenceCohesion: "Coherence & Cohesion",
  lexicalResource: "Lexical Resource",
  grammaticalRange: "Grammatical Range & Accuracy",
};

function normalizeStrength(item: string | StrengthItem): string {
  if (typeof item === "string") return item;
  return item.text;
}

function normalizeSuggestion(item: string | SuggestionItem): string {
  if (typeof item === "string") return item;
  return `${item.problem} → ${item.fix}${item.explanation ? ` (${item.explanation})` : ""}`;
}

function mapCriteria(
  result: Pick<
    GradingResult,
    "taskResponse" | "coherenceCohesion" | "lexicalResource" | "grammaticalRange"
  >,
  labels: PdfExportCriterionLabels = DEFAULT_CRITERION_LABELS,
): PdfExportCriterion[] {
  const entries: Array<[keyof PdfExportCriterionLabels, CriteriaScore]> = [
    ["taskResponse", result.taskResponse],
    ["coherenceCohesion", result.coherenceCohesion],
    ["lexicalResource", result.lexicalResource],
    ["grammaticalRange", result.grammaticalRange],
  ];

  return entries.map(([key, score]) => ({
    key,
    label: labels[key],
    band: score.band,
    description: score.description,
    strengths: score.strengths.map(normalizeStrength),
    weaknesses: score.weaknesses,
    suggestions: score.suggestions.map(normalizeSuggestion),
  }));
}

export function collectTopErrorExamples(
  errors: GrammarError[],
  max = PDF_EXPORT_MAX_ERROR_EXAMPLES,
): PdfExportErrorExample[] {
  const collected: PdfExportErrorExample[] = [];
  for (const group of errors) {
    for (const example of group.examples) {
      collected.push({
        category: group.category,
        text: example.text,
        correction: example.correction,
        explanation: example.explanation,
      });
      if (collected.length >= max) return collected;
    }
  }
  return collected;
}

function buildGradedTaskSection(input: {
  taskKey: PdfExportTaskSection["taskKey"];
  taskLabel: string;
  result: GradingResult;
  essayContent?: string | null;
  question?: QuestionSummary | null;
  criterionLabels?: PdfExportCriterionLabels;
}): PdfExportTaskSection {
  return {
    taskKey: input.taskKey,
    taskLabel: input.taskLabel,
    questionTitle: input.question?.title,
    questionType: input.question?.type,
    prompt: input.question?.prompt,
    overallBand: input.result.overallBand,
    wordCount: input.result.wordCount,
    // Legacy stored `over` warnings are not user-facing in UI or PDF.
    wordCountWarning:
      input.result.wordCountWarning?.status === "under"
        ? input.result.wordCountWarning.messageVi
        : undefined,
    criteria: mapCriteria(input.result, input.criterionLabels),
    strengthsSummary: input.result.strengthsSummary,
    essay: input.essayContent?.trim() ? input.essayContent : undefined,
    topErrors: collectTopErrorExamples(input.result.errors),
    improvedEssay: input.result.fullEssayRewrite,
  };
}

export function buildSingleGradingPdfDocument(input: {
  result: GradingResult;
  essayContent?: string | null;
  question?: QuestionSummary | null;
  exportedAt?: Date;
  brand?: string;
  title?: string;
  disclaimer?: string;
  criterionLabels?: PdfExportCriterionLabels;
}): PdfExportDocument {
  const exportedAt = input.exportedAt ?? new Date();
  return {
    mode: "single",
    brand: input.brand ?? "WriteBuddy",
    exportedAtIso: exportedAt.toISOString(),
    title: input.title ?? "IELTS Writing Study Report",
    overallBand: input.result.overallBand,
    sections: [
      buildGradedTaskSection({
        taskKey: "single",
        taskLabel: input.question?.task === "task1" ? "Task 1" : input.question?.task === "task2" ? "Task 2" : "Task",
        result: input.result,
        essayContent: input.essayContent,
        question: input.question,
        criterionLabels: input.criterionLabels,
      }),
    ],
    disclaimer:
      input.disclaimer ??
      "Scores and feedback are for reference only. Official IELTS results may differ.",
  };
}

function unavailableSection(
  taskKey: "task1" | "task2",
  taskLabel: string,
  reason: string,
): PdfExportTaskSection {
  return {
    taskKey,
    taskLabel,
    unavailable: true,
    unavailableReason: reason,
    criteria: [],
    topErrors: [],
  };
}

export function isGradedFullTestResult(
  result: FullTestDisplayResult | null | undefined,
): result is GradingResult {
  return Boolean(result && !isNoResponseResult(result));
}

export function buildFullTestGradingPdfDocument(input: {
  task1Result: FullTestDisplayResult | null;
  task2Result: FullTestDisplayResult | null;
  task1EssayContent?: string | null;
  task2EssayContent?: string | null;
  task1Question?: QuestionSummary | null;
  task2Question?: QuestionSummary | null;
  exportedAt?: Date;
  brand?: string;
  title?: string;
  disclaimer?: string;
  criterionLabels?: PdfExportCriterionLabels;
  unavailableLabels?: {
    missing: string;
    noResponse: string;
  };
}): PdfExportDocument {
  const exportedAt = input.exportedAt ?? new Date();
  const missingLabel = input.unavailableLabels?.missing ?? "Result unavailable";
  const noResponseLabel = input.unavailableLabels?.noResponse ?? "No response";

  const task1Band = getFullTestTaskBand(input.task1Result);
  const task2Band = getFullTestTaskBand(input.task2Result);
  const overallBand =
    input.task1Result && input.task2Result
      ? fullTestOverallBand(task1Band ?? 0, task2Band ?? 0)
      : undefined;

  const sections: PdfExportTaskSection[] = [];

  if (isGradedFullTestResult(input.task1Result)) {
    sections.push(
      buildGradedTaskSection({
        taskKey: "task1",
        taskLabel: "Task 1",
        result: input.task1Result,
        essayContent: input.task1EssayContent,
        question: input.task1Question,
        criterionLabels: input.criterionLabels,
      }),
    );
  } else if (isNoResponseResult(input.task1Result)) {
    sections.push(unavailableSection("task1", "Task 1", noResponseLabel));
  } else {
    sections.push(unavailableSection("task1", "Task 1", missingLabel));
  }

  if (isGradedFullTestResult(input.task2Result)) {
    sections.push(
      buildGradedTaskSection({
        taskKey: "task2",
        taskLabel: "Task 2",
        result: input.task2Result,
        essayContent: input.task2EssayContent,
        question: input.task2Question,
        criterionLabels: input.criterionLabels,
      }),
    );
  } else if (isNoResponseResult(input.task2Result)) {
    sections.push(unavailableSection("task2", "Task 2", noResponseLabel));
  } else {
    sections.push(unavailableSection("task2", "Task 2", missingLabel));
  }

  return {
    mode: "full-test",
    brand: input.brand ?? "WriteBuddy",
    exportedAtIso: exportedAt.toISOString(),
    title: input.title ?? "IELTS Full Test Study Report",
    overallBand,
    overallNote: "Overall uses Task 2 double-weighted average (rounded to nearest 0.5).",
    task1Band,
    task2Band,
    sections,
    disclaimer:
      input.disclaimer ??
      "Scores and feedback are for reference only. Official IELTS results may differ.",
  };
}
