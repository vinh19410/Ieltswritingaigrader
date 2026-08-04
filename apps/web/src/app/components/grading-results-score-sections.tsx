import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { AlertCircle, ArrowUpCircle, CheckCircle2, Info, TrendingUp } from "lucide-react";
import type { GradingResult } from "../app-flow-store";
import type { InlineErrorCriterion, StrengthItem, SuggestionItem } from "@writebuddy/contracts";
import type { EssayAnnotationItem, EssayAnnotationModel } from "./essay-annotation-view";
import type { CriterionTabValue } from "./grading-criterion-tab-values";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { GradingSubCriteriaGrid } from "./grading-sub-criteria-grid";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { RadialScoreDisplay } from "./radial-score-display";
import { CriteriaInlineErrors } from "./grading-criteria-inline-errors";
import {
  getBandBarWidthPercent,
  getBandColorClass,
  getBandLabelKey,
} from "./grading-band-color";

type CriteriaScore = GradingResult["taskResponse"];

function getBandLabel(band: number, t: (key: string) => string): string {
  return t(`grading.bandLabel.${getBandLabelKey(band)}`);
}

function CriteriaBar({
  label,
  band,
  shortCode,
  criterion,
}: {
  label: string;
  band: number;
  shortCode: string;
  criterion: InlineErrorCriterion;
}) {
  const percentage = getBandBarWidthPercent(band);
  // v2 hero colors each criterion by its own identity (matching the criterion tabs/annotations
  // below), not by band score, so the four bars stay visually distinct and consistent app-wide.
  const barColor = CRITERION_STYLES[criterion].solidBarClass;

  return (
    <div className="flex items-center gap-4">
      <div
        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-xs font-bold text-white ${barColor}`}
        aria-hidden="true"
      >
        {shortCode}
      </div>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="truncate text-sm font-medium">{label}</span>
          <span className="shrink-0 text-sm font-bold tabular-nums">{band.toFixed(1)}</span>
        </div>
        <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/50">
          <div
            className={`h-full rounded-full transition-all duration-700 ease-out ${barColor}`}
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    </div>
  );
}

function StrengthItemRow({ item }: { item: StrengthItem | string }) {
  if (typeof item === "string") {
    return <li className="text-sm text-muted-foreground">{item}</li>;
  }

  return (
    <li className="space-y-0.5">
      <p className="text-sm text-muted-foreground">{item.text}</p>
      {item.canUpgradeFurther && item.upgradeHint && (
        <p className="flex items-start gap-1 text-xs text-blue-600 dark:text-blue-400">
          <ArrowUpCircle className="mt-0.5 h-3 w-3 shrink-0" aria-hidden="true" />
          {item.upgradeHint}
        </p>
      )}
    </li>
  );
}

function SuggestionItemRow({ item }: { item: SuggestionItem | string }) {
  if (typeof item === "string") {
    return <li className="text-sm text-muted-foreground">{item}</li>;
  }

  return (
    <li className="space-y-1">
      <p className="text-sm text-muted-foreground">{item.explanation}</p>
      <div className="rounded-md border bg-muted/30 px-3 py-2 text-xs space-y-1">
        <p>
          <span className="font-medium text-muted-foreground">Gốc: </span>
          <span className="line-through text-orange-600 dark:text-orange-400">"{item.problem}"</span>
        </p>
        <p>
          <span className="font-medium text-muted-foreground">Cải thiện: </span>
          <span className="italic text-green-700 dark:text-green-400">"{item.fix}"</span>
        </p>
      </div>
    </li>
  );
}

function ScoreDetail({
  title,
  score,
  criterion,
  inlineErrorItems,
  onSelectError,
}: {
  title: string;
  score: CriteriaScore;
  criterion: InlineErrorCriterion;
  inlineErrorItems: EssayAnnotationItem[];
  onSelectError: (item: EssayAnnotationItem) => void;
}) {
  const { t } = useTranslation("common");

  return (
    <Card>
      <CardHeader className="pb-4">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-base font-bold text-white ${getBandColorClass(score.band)}`}
            aria-hidden="true"
          >
            {score.band.toFixed(1)}
          </div>
          <CardTitle className="text-lg">{title}</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 border-t pt-4">
        <GradingSubCriteriaGrid subCriteria={score.subCriteria} />
        <p className="text-sm text-muted-foreground">{score.description}</p>

        {/* Inline errors for this criterion */}
        <CriteriaInlineErrors
          criterion={criterion}
          items={inlineErrorItems}
          onSelect={onSelectError}
        />

        {/* Strengths */}
        {score.strengths.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-green-600">
              <CheckCircle2 className="h-4 w-4" />
              {t("grading.strengths")}
            </div>
            <ul className="ml-6 space-y-2">
              {score.strengths.map((item, index) => (
                <StrengthItemRow key={index} item={item} />
              ))}
            </ul>
          </div>
        )}

        {/* Weaknesses */}
        <ScoreList
          items={score.weaknesses}
          label={t("grading.improvements")}
          icon={<AlertCircle className="h-4 w-4" />}
          className="text-orange-600"
        />

        {/* Suggestions */}
        {score.suggestions.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-blue-600">
              <TrendingUp className="h-4 w-4" />
              {t("grading.suggestions")}
            </div>
            <ul className="ml-6 space-y-3">
              {score.suggestions.map((item, index) => (
                <SuggestionItemRow key={index} item={item} />
              ))}
            </ul>
          </div>
        )}

      </CardContent>
    </Card>
  );
}

function ScoreList({
  items,
  label,
  icon,
  className,
}: {
  items: string[];
  label: string;
  icon: ReactNode;
  className: string;
}) {
  if (items.length === 0) return null;

  return (
    <div className="space-y-1">
      <div className={`flex items-center gap-2 text-sm font-medium ${className}`}>
        {icon}
        {label}
      </div>
      <ul className="ml-6 space-y-1">
        {items.map((item, index) => (
          <li key={index} className="text-sm text-muted-foreground">
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Hero score zone (v2): a gauge card beside a criteria-breakdown card. RT5 — kept as ONE grid
 * child spanning the full row (`lg:col-span-2`, internal `md:grid-cols-12` split) so the outer
 * `GradingResults` masonry pairing of every other card is unaffected regardless of which
 * optional cards (strengths summary, score delta, quota banner) are present.
 */
export function OverallBandSection({ result }: { result: GradingResult }) {
  const { t } = useTranslation(["common", "submission"]);

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-12 lg:col-span-2">
      <Card className="flex flex-col items-center justify-center gap-1 md:col-span-4">
        <CardContent className="flex flex-col items-center gap-1 pt-6">
          <RadialScoreDisplay score={result.overallBand} size={180} />
          <span className="mt-1 text-base font-semibold">{t("common:grading.overall")}</span>
          <span className="text-sm text-muted-foreground">
            {getBandLabel(result.overallBand, t)}
          </span>
          <div className="mt-2 flex max-w-64 items-start gap-2 rounded-md bg-muted/45 px-3 py-2 text-left">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              {t("common:grading.overallBandDisclaimer")}
            </p>
          </div>
        </CardContent>
      </Card>
      <Card className="md:col-span-8">
        <CardContent className="flex h-full flex-col justify-center gap-5 pt-6">
          <CriteriaBar
            shortCode="TR"
            criterion="taskResponse"
            label={t("submission:grading.criteria.taskResponse")}
            band={result.taskResponse.band}
          />
          <CriteriaBar
            shortCode="CC"
            criterion="coherenceCohesion"
            label={t("submission:grading.criteria.coherenceCohesion")}
            band={result.coherenceCohesion.band}
          />
          <CriteriaBar
            shortCode="LR"
            criterion="lexicalResource"
            label={t("submission:grading.criteria.lexicalResource")}
            band={result.lexicalResource.band}
          />
          <CriteriaBar
            shortCode="GR"
            criterion="grammaticalRange"
            label={t("submission:grading.criteria.grammaticalRange")}
            band={result.grammaticalRange.band}
          />
        </CardContent>
      </Card>
    </div>
  );
}

interface CriteriaTabsSectionProps {
  result: GradingResult;
  inlineErrorItems: EssayAnnotationItem[];
  annotationModel: EssayAnnotationModel | null;
  activeTab: CriterionTabValue;
  onTabChange: (value: CriterionTabValue) => void;
  onSelectError: (item: EssayAnnotationItem) => void;
}

export function CriteriaTabsSection({
  result,
  inlineErrorItems,
  activeTab,
  onTabChange,
  onSelectError,
}: CriteriaTabsSectionProps) {
  const { t } = useTranslation("submission");

  function errorCountForCriterion(criterion: InlineErrorCriterion): number {
    return inlineErrorItems.filter((i) => i.criterion === criterion).length;
  }

  function TabLabel({ labelKey, criterion }: { labelKey: string; criterion: InlineErrorCriterion }) {
    const count = errorCountForCriterion(criterion);
    return (
      <span className="flex items-center gap-1.5">
        {t(labelKey)}
        {count > 0 && (
          <Badge variant="secondary" className="h-4 min-w-4 px-1 text-[10px] leading-none">
            {count}
          </Badge>
        )}
      </span>
    );
  }

  return (
    <section className="space-y-4">
      <Tabs value={activeTab} onValueChange={(value) => onTabChange(value as CriterionTabValue)} className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1.5 xl:grid-cols-4">
          <TabsTrigger value="taskResponse" className={`whitespace-normal px-2 py-2.5 text-xs sm:text-sm ${CRITERION_STYLES.taskResponse.tabTriggerClass}`}>
            <TabLabel labelKey="grading.criteria.taskResponse" criterion="taskResponse" />
          </TabsTrigger>
          <TabsTrigger value="coherence" className={`whitespace-normal px-2 py-2.5 text-xs sm:text-sm ${CRITERION_STYLES.coherenceCohesion.tabTriggerClass}`}>
            <TabLabel labelKey="grading.criteria.coherenceCohesion" criterion="coherenceCohesion" />
          </TabsTrigger>
          <TabsTrigger value="lexical" className={`whitespace-normal px-2 py-2.5 text-xs sm:text-sm ${CRITERION_STYLES.lexicalResource.tabTriggerClass}`}>
            <TabLabel labelKey="grading.criteria.lexicalResource" criterion="lexicalResource" />
          </TabsTrigger>
          <TabsTrigger value="grammar" className={`whitespace-normal px-2 py-2.5 text-xs sm:text-sm ${CRITERION_STYLES.grammaticalRange.tabTriggerClass}`}>
            <TabLabel labelKey="grading.criteria.grammaticalRange" criterion="grammaticalRange" />
          </TabsTrigger>
        </TabsList>
        <TabsContent value="taskResponse" className="mt-5">
          <ScoreDetail
            title={t("grading.criteria.taskResponse")}
            score={result.taskResponse}
            criterion="taskResponse"
            inlineErrorItems={inlineErrorItems}
            onSelectError={onSelectError}
          />
        </TabsContent>
        <TabsContent value="coherence" className="mt-5">
          <ScoreDetail
            title={t("grading.criteria.coherenceCohesion")}
            score={result.coherenceCohesion}
            criterion="coherenceCohesion"
            inlineErrorItems={inlineErrorItems}
            onSelectError={onSelectError}
          />
        </TabsContent>
        <TabsContent value="lexical" className="mt-5">
          <ScoreDetail
            title={t("grading.criteria.lexicalResource")}
            score={result.lexicalResource}
            criterion="lexicalResource"
            inlineErrorItems={inlineErrorItems}
            onSelectError={onSelectError}
          />
        </TabsContent>
        <TabsContent value="grammar" className="mt-5">
          <ScoreDetail
            title={t("grading.criteria.grammaticalRange")}
            score={result.grammaticalRange}
            criterion="grammaticalRange"
            inlineErrorItems={inlineErrorItems}
            onSelectError={onSelectError}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
