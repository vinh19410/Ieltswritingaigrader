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
  tabTriggerClass: string;      // score tab inactive and active color
  textClass: string;            // text color on highlight
  solidBarClass: string;        // saturated fill for the v2 hero criterion square + progress bar
};

export const CRITERION_STYLES: Record<CriterionKey, CriterionStyle> = {
  taskResponse: {
    labelKey: "grading.criterionNav.taskResponse",
    buttonClass: "bg-blue-100 border-blue-400 dark:bg-blue-900/40 dark:border-blue-600",
    badgeClass: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
    highlightClass: "bg-blue-100 text-blue-900 dark:bg-blue-900/40 dark:text-blue-200",
    activeHighlightClass:
      "bg-blue-300 text-blue-950 ring-2 ring-blue-500 ring-offset-2 ring-offset-background dark:bg-blue-700 dark:text-blue-50",
    tabTriggerClass:
      "border-blue-200 bg-blue-50 text-blue-800 hover:bg-blue-100 data-[state=active]:border-blue-500 data-[state=active]:bg-blue-100 data-[state=active]:text-blue-950 dark:border-blue-800/70 dark:bg-blue-950/30 dark:text-blue-300 dark:hover:bg-blue-900/40 dark:data-[state=active]:border-blue-500 dark:data-[state=active]:bg-blue-900/50 dark:data-[state=active]:text-blue-100",
    textClass: "text-blue-800 dark:text-blue-300",
    solidBarClass: "bg-blue-500",
  },
  coherenceCohesion: {
    labelKey: "grading.criterionNav.coherenceCohesion",
    buttonClass: "bg-purple-100 border-purple-400 dark:bg-purple-900/40 dark:border-purple-600",
    badgeClass: "bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300",
    highlightClass: "bg-purple-100 text-purple-900 dark:bg-purple-900/40 dark:text-purple-200",
    activeHighlightClass:
      "bg-purple-300 text-purple-950 ring-2 ring-purple-500 ring-offset-2 ring-offset-background dark:bg-purple-700 dark:text-purple-50",
    tabTriggerClass:
      "border-purple-200 bg-purple-50 text-purple-800 hover:bg-purple-100 data-[state=active]:border-purple-500 data-[state=active]:bg-purple-100 data-[state=active]:text-purple-950 dark:border-purple-800/70 dark:bg-purple-950/30 dark:text-purple-300 dark:hover:bg-purple-900/40 dark:data-[state=active]:border-purple-500 dark:data-[state=active]:bg-purple-900/50 dark:data-[state=active]:text-purple-100",
    textClass: "text-purple-800 dark:text-purple-300",
    solidBarClass: "bg-purple-500",
  },
  lexicalResource: {
    labelKey: "grading.criterionNav.lexicalResource",
    buttonClass: "bg-amber-100 border-amber-400 dark:bg-amber-900/40 dark:border-amber-600",
    badgeClass: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
    highlightClass: "bg-amber-100 text-amber-900 dark:bg-amber-900/40 dark:text-amber-200",
    activeHighlightClass:
      "bg-amber-300 text-amber-950 ring-2 ring-amber-500 ring-offset-2 ring-offset-background dark:bg-amber-700 dark:text-amber-50",
    tabTriggerClass:
      "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100 data-[state=active]:border-amber-500 data-[state=active]:bg-amber-100 data-[state=active]:text-amber-950 dark:border-amber-800/70 dark:bg-amber-950/30 dark:text-amber-300 dark:hover:bg-amber-900/40 dark:data-[state=active]:border-amber-500 dark:data-[state=active]:bg-amber-900/50 dark:data-[state=active]:text-amber-100",
    textClass: "text-amber-800 dark:text-amber-300",
    solidBarClass: "bg-amber-500",
  },
  grammaticalRange: {
    labelKey: "grading.criterionNav.grammaticalRange",
    buttonClass: "bg-red-100 border-red-400 dark:bg-red-900/40 dark:border-red-600",
    badgeClass: "bg-red-100 text-red-800 dark:bg-red-900/40 dark:text-red-300",
    highlightClass: "bg-red-100 text-red-900 dark:bg-red-900/40 dark:text-red-200",
    activeHighlightClass:
      "bg-red-300 text-red-950 ring-2 ring-red-500 ring-offset-2 ring-offset-background dark:bg-red-700 dark:text-red-50",
    tabTriggerClass:
      "border-red-200 bg-red-50 text-red-800 hover:bg-red-100 data-[state=active]:border-red-500 data-[state=active]:bg-red-100 data-[state=active]:text-red-950 dark:border-red-800/70 dark:bg-red-950/30 dark:text-red-300 dark:hover:bg-red-900/40 dark:data-[state=active]:border-red-500 dark:data-[state=active]:bg-red-900/50 dark:data-[state=active]:text-red-100",
    textClass: "text-red-800 dark:text-red-300",
    solidBarClass: "bg-red-500",
  },
  uncategorized: {
    labelKey: "grading.criterionNav.uncategorized",
    buttonClass: "bg-gray-100 border-gray-400 dark:bg-gray-800/40 dark:border-gray-600",
    badgeClass: "bg-gray-100 text-gray-700 dark:bg-gray-800/40 dark:text-gray-300",
    highlightClass: "bg-gray-100 text-gray-900 dark:bg-gray-800/40 dark:text-gray-200",
    activeHighlightClass:
      "bg-gray-300 text-gray-950 ring-2 ring-gray-500 ring-offset-2 ring-offset-background dark:bg-gray-600 dark:text-gray-50",
    tabTriggerClass:
      "border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100 data-[state=active]:border-gray-500 data-[state=active]:bg-gray-100 data-[state=active]:text-gray-950 dark:border-gray-700 dark:bg-gray-900/30 dark:text-gray-300 dark:hover:bg-gray-800/50 dark:data-[state=active]:border-gray-500 dark:data-[state=active]:bg-gray-800 dark:data-[state=active]:text-gray-100",
    textClass: "text-gray-700 dark:text-gray-300",
    solidBarClass: "bg-gray-400",
  },
};
