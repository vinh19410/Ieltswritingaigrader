import type { InlineErrorCriterion } from "@writebuddy/contracts";

export const CRITERION_ORDER: (InlineErrorCriterion | "uncategorized")[] = [
  "taskResponse",
  "coherenceCohesion",
  "lexicalResource",
  "grammaticalRange",
];

export type CriterionKey = InlineErrorCriterion | "uncategorized";

type CriterionStyle = {
  labelKey: string;             // i18n key under grading.criterion.*
  buttonClass: string;          // selected state button bg
  badgeClass: string;           // badge background
  highlightClass: string;       // essay span background
  activeHighlightClass: string; // essay span active state
  textClass: string;            // text color on highlight
};

export const CRITERION_STYLES: Record<CriterionKey, CriterionStyle> = {
  taskResponse: {
    labelKey: "grading.criterionNav.taskResponse",
    buttonClass: "bg-blue-100 border-blue-400 dark:bg-blue-900/40 dark:border-blue-600",
    badgeClass: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    highlightClass: "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200",
    activeHighlightClass:
      "bg-blue-300 text-blue-950 ring-2 ring-blue-500 ring-offset-2 ring-offset-background dark:bg-blue-700 dark:text-blue-50",
    textClass: "text-blue-800 dark:text-blue-300",
  },
  coherenceCohesion: {
    labelKey: "grading.criterionNav.coherenceCohesion",
    buttonClass: "bg-purple-100 border-purple-400 dark:bg-purple-900/40 dark:border-purple-600",
    badgeClass: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
    highlightClass: "bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200",
    activeHighlightClass:
      "bg-purple-300 text-purple-950 ring-2 ring-purple-500 ring-offset-2 ring-offset-background dark:bg-purple-700 dark:text-purple-50",
    textClass: "text-purple-800 dark:text-purple-300",
  },
  lexicalResource: {
    labelKey: "grading.criterionNav.lexicalResource",
    buttonClass: "bg-amber-100 border-amber-400 dark:bg-amber-900/40 dark:border-amber-600",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    highlightClass: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
    activeHighlightClass:
      "bg-amber-300 text-amber-950 ring-2 ring-amber-500 ring-offset-2 ring-offset-background dark:bg-amber-700 dark:text-amber-50",
    textClass: "text-amber-800 dark:text-amber-300",
  },
  grammaticalRange: {
    labelKey: "grading.criterionNav.grammaticalRange",
    buttonClass: "bg-red-100 border-red-400 dark:bg-red-900/40 dark:border-red-600",
    badgeClass: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
    highlightClass: "bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200",
    activeHighlightClass:
      "bg-red-300 text-red-950 ring-2 ring-red-500 ring-offset-2 ring-offset-background dark:bg-red-700 dark:text-red-50",
    textClass: "text-red-800 dark:text-red-300",
  },
  uncategorized: {
    labelKey: "grading.criterionNav.uncategorized",
    buttonClass: "bg-gray-100 border-gray-400 dark:bg-gray-800/40 dark:border-gray-600",
    badgeClass: "bg-gray-100 text-gray-700 dark:bg-gray-800/40 dark:text-gray-300",
    highlightClass: "bg-gray-100 text-gray-900 dark:bg-gray-800/40 dark:text-gray-200",
    activeHighlightClass:
      "bg-gray-300 text-gray-950 ring-2 ring-gray-500 ring-offset-2 ring-offset-background dark:bg-gray-600 dark:text-gray-50",
    textClass: "text-gray-700 dark:text-gray-300",
  },
};
