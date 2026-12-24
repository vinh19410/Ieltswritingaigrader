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

/**
 * Colours come from the --criterion-* tokens in styles/theme.css, which already
 * switch with the theme. The `dark:` classes on the tabs repeat the same token
 * only to override the `dark:` defaults of ui/tabs.tsx.
 * Keep every class name whole: Tailwind cannot see names built at runtime.
 */
export const CRITERION_STYLES: Record<CriterionKey, CriterionStyle> = {
  taskResponse: {
    labelKey: "grading.criterionNav.taskResponse",
    buttonClass: "bg-criterion-tr-active border-criterion-tr-border",
    badgeClass: "bg-criterion-tr-active text-criterion-tr-foreground",
    highlightClass: "bg-criterion-tr-soft text-foreground underline decoration-2 underline-offset-4 decoration-criterion-tr-solid",
    activeHighlightClass: "bg-criterion-tr-active text-foreground ring-2 ring-criterion-tr-solid",
    tabTriggerClass:
      "border-criterion-tr-border bg-criterion-tr-soft text-criterion-tr-foreground hover:bg-criterion-tr-active data-[state=active]:border-criterion-tr-solid data-[state=active]:bg-criterion-tr-active data-[state=active]:text-criterion-tr-foreground dark:text-criterion-tr-foreground dark:data-[state=active]:border-criterion-tr-solid dark:data-[state=active]:bg-criterion-tr-active dark:data-[state=active]:text-criterion-tr-foreground",
    textClass: "text-criterion-tr-foreground",
    solidBarClass: "bg-criterion-tr-solid",
  },
  coherenceCohesion: {
    labelKey: "grading.criterionNav.coherenceCohesion",
    buttonClass: "bg-criterion-cc-active border-criterion-cc-border",
    badgeClass: "bg-criterion-cc-active text-criterion-cc-foreground",
    highlightClass: "bg-criterion-cc-soft text-foreground underline decoration-2 underline-offset-4 decoration-criterion-cc-solid",
    activeHighlightClass: "bg-criterion-cc-active text-foreground ring-2 ring-criterion-cc-solid",
    tabTriggerClass:
      "border-criterion-cc-border bg-criterion-cc-soft text-criterion-cc-foreground hover:bg-criterion-cc-active data-[state=active]:border-criterion-cc-solid data-[state=active]:bg-criterion-cc-active data-[state=active]:text-criterion-cc-foreground dark:text-criterion-cc-foreground dark:data-[state=active]:border-criterion-cc-solid dark:data-[state=active]:bg-criterion-cc-active dark:data-[state=active]:text-criterion-cc-foreground",
    textClass: "text-criterion-cc-foreground",
    solidBarClass: "bg-criterion-cc-solid",
  },
  lexicalResource: {
    labelKey: "grading.criterionNav.lexicalResource",
    buttonClass: "bg-criterion-lr-active border-criterion-lr-border",
    badgeClass: "bg-criterion-lr-active text-criterion-lr-foreground",
    highlightClass: "bg-criterion-lr-soft text-foreground underline decoration-2 underline-offset-4 decoration-criterion-lr-solid",
    activeHighlightClass: "bg-criterion-lr-active text-foreground ring-2 ring-criterion-lr-solid",
    tabTriggerClass:
      "border-criterion-lr-border bg-criterion-lr-soft text-criterion-lr-foreground hover:bg-criterion-lr-active data-[state=active]:border-criterion-lr-solid data-[state=active]:bg-criterion-lr-active data-[state=active]:text-criterion-lr-foreground dark:text-criterion-lr-foreground dark:data-[state=active]:border-criterion-lr-solid dark:data-[state=active]:bg-criterion-lr-active dark:data-[state=active]:text-criterion-lr-foreground",
    textClass: "text-criterion-lr-foreground",
    solidBarClass: "bg-criterion-lr-solid",
  },
  grammaticalRange: {
    labelKey: "grading.criterionNav.grammaticalRange",
    buttonClass: "bg-criterion-gra-active border-criterion-gra-border",
    badgeClass: "bg-criterion-gra-active text-criterion-gra-foreground",
    highlightClass: "bg-criterion-gra-soft text-foreground underline decoration-2 underline-offset-4 decoration-criterion-gra-solid",
    activeHighlightClass: "bg-criterion-gra-active text-foreground ring-2 ring-criterion-gra-solid",
    tabTriggerClass:
      "border-criterion-gra-border bg-criterion-gra-soft text-criterion-gra-foreground hover:bg-criterion-gra-active data-[state=active]:border-criterion-gra-solid data-[state=active]:bg-criterion-gra-active data-[state=active]:text-criterion-gra-foreground dark:text-criterion-gra-foreground dark:data-[state=active]:border-criterion-gra-solid dark:data-[state=active]:bg-criterion-gra-active dark:data-[state=active]:text-criterion-gra-foreground",
    textClass: "text-criterion-gra-foreground",
    solidBarClass: "bg-criterion-gra-solid",
  },
  uncategorized: {
    labelKey: "grading.criterionNav.uncategorized",
    buttonClass: "bg-muted border-border",
    badgeClass: "bg-muted text-muted-foreground",
    highlightClass: "bg-muted text-foreground underline decoration-2 underline-offset-4 decoration-muted-foreground",
    activeHighlightClass: "bg-muted text-foreground ring-2 ring-muted-foreground",
    tabTriggerClass:
      "border-border bg-muted text-muted-foreground hover:bg-muted data-[state=active]:border-muted-foreground data-[state=active]:bg-muted data-[state=active]:text-muted-foreground dark:text-muted-foreground dark:data-[state=active]:border-muted-foreground dark:data-[state=active]:bg-muted dark:data-[state=active]:text-muted-foreground",
    textClass: "text-muted-foreground",
    solidBarClass: "bg-muted-foreground",
  },
};
