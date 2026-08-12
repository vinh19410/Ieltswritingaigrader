import type { GradingResult } from "../app-flow-store";
import { cn } from "./ui/utils";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";

type SubCriteria = NonNullable<GradingResult["taskResponse"]["subCriteria"]>;

function formatSubCriteriaLabel(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/^./, (char) => char.toUpperCase());
}

function getScoreBadgeClassName(score: number): string {
  if (score >= 8) return "border-green-200 bg-green-50 text-green-700 dark:border-green-900/50 dark:bg-green-950/30 dark:text-green-300";
  if (score >= 6) return "border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-300";
  return "border-red-200 bg-red-50 text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300";
}

// IELTS band scale caps at 9; guard against historical records or model drift
// that could otherwise render values > 9.
const MAX_IELTS_BAND = 9;

function clampToBand(score: number): number {
  if (!Number.isFinite(score)) return 0;
  if (score > MAX_IELTS_BAND) return MAX_IELTS_BAND;
  if (score < 0) return 0;
  return score;
}

const CRITERION_KEY_MAP: Record<string, keyof typeof CRITERION_STYLES> = {
  relevanceToPrompt: "taskResponse",
  keyDataSelection: "taskResponse",
  depthOfIdeas: "taskResponse",
  appropriatenessOfFormat: "taskResponse",
  dataAccuracy: "taskResponse",
  positionClarity: "taskResponse",
  ideaDevelopment: "taskResponse",
  exampleQuality: "taskResponse",
  wordCount: "taskResponse",
  logicalOrganization: "coherenceCohesion",
  introductionAndConclusion: "coherenceCohesion",
  cohesiveDevices: "coherenceCohesion",
  paragraphing: "coherenceCohesion",
  vocabularyRange: "lexicalResource",
  lexicalAccuracy: "lexicalResource",
  spellingAndWordFormation: "lexicalResource",
  sentenceStructureVariety: "grammaticalRange",
  grammarAccuracy: "grammaticalRange",
  punctuationUsage: "grammaticalRange",
};

const CRITERION_BORDER_CLASS: Record<keyof typeof CRITERION_STYLES, string> = {
  taskResponse: "border-l-blue-400",
  coherenceCohesion: "border-l-purple-400",
  lexicalResource: "border-l-amber-400",
  grammaticalRange: "border-l-red-400",
  uncategorized: "border-l-gray-400",
};

function getCriterionBorderClass(key: string): string {
  const criterion = CRITERION_KEY_MAP[key];
  return criterion ? (CRITERION_BORDER_CLASS[criterion] ?? "border-l-gray-300") : "border-l-gray-300";
}

export function GradingSubCriteriaGrid({ subCriteria }: { subCriteria?: SubCriteria }) {
  const entries = Object.entries(subCriteria ?? {});
  if (entries.length === 0) return null;

  return (
    <div className="grid gap-2 rounded-md border bg-muted/20 p-3 sm:grid-cols-2">
      {entries.map(([key, score]) => {
        const displayScore = clampToBand(score);
        return (
          <div key={key} className={cn("flex items-center justify-between gap-3 rounded-md bg-background px-3 py-2 border-l-4", getCriterionBorderClass(key))}>
            <span className="min-w-0 text-sm font-medium text-muted-foreground">
              {formatSubCriteriaLabel(key)}
            </span>
            <span
              className={cn(
                "shrink-0 rounded-md border px-2 py-0.5 text-sm font-bold tabular-nums",
                getScoreBadgeClassName(displayScore)
              )}
            >
              {displayScore.toFixed(1)}
            </span>
          </div>
        );
      })}
    </div>
  );
}
