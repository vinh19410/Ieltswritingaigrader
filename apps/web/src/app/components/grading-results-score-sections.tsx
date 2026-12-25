import { useTranslation } from "react-i18next";
import { useId, type ReactNode, type Ref } from "react";
import { AlertCircle, ArrowUpCircle, CheckCircle2, TrendingUp } from "lucide-react";
import type { GradingResult } from "../app-flow-store";
import type { InlineErrorCriterion, StrengthItem, SuggestionItem } from "@writebuddy/contracts";
import type { EssayAnnotationItem, EssayAnnotationModel } from "./essay-annotation-view";
import { CRITERION_TAB_VALUE_BY_CRITERION, type CriterionTabValue } from "./grading-criterion-tab-values";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { cn } from "./ui/utils";
import { GradingSubCriteriaGrid } from "./grading-sub-criteria-grid";
import { MeoCam } from "./meo-cam";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { RadialScoreDisplay } from "./radial-score-display";
import { CriteriaInlineErrors, LabelledText } from "./grading-criteria-inline-errors";
import { getBandBarWidthPercent, getBandLabelKey } from "./grading-band-color";

type CriteriaScore = GradingResult["taskResponse"];

/** The official IELTS order, which is also how ties for the lowest band are settled. */
const CRITERIA: readonly { criterion: InlineErrorCriterion; code: string }[] = [
  { criterion: "taskResponse", code: "TR" },
  { criterion: "coherenceCohesion", code: "CC" },
  { criterion: "lexicalResource", code: "LR" },
  { criterion: "grammaticalRange", code: "GRA" },
];

export function getLowestCriterion(result: GradingResult): {
  criterion: InlineErrorCriterion;
  band: number;
  isTieOfAll: boolean;
} {
  const bands = CRITERIA.map(({ criterion }) => ({ criterion, band: result[criterion].band }));
  const lowest = bands.reduce((low, next) => (next.band < low.band ? next : low));
  return { ...lowest, isTieOfAll: bands.every(({ band }) => band === lowest.band) };
}

function CriterionCard({
  criterion,
  code,
  band,
  isActive,
  onSelect,
}: {
  criterion: InlineErrorCriterion;
  code: string;
  band: number;
  isActive: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation(["results", "submission"]);
  const style = CRITERION_STYLES[criterion];
  const name = t(`submission:grading.criteria.${criterion}`);

  return (
    <button
      type="button"
      aria-pressed={isActive}
      aria-label={t("results:overview.criterionButton", { code, criterion: name, band: band.toFixed(1) })}
      className={cn(
        "flex min-w-0 flex-col gap-1.5 rounded-lg border bg-card p-3 text-left transition-[border-color,box-shadow] hover:border-primary focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ring",
        isActive && "border-primary ring-1 ring-primary",
      )}
      onClick={onSelect}
    >
      <span className="flex w-full items-center justify-between gap-2">
        <span
          className={cn(
            "inline-flex h-6 min-w-9 items-center justify-center rounded-md px-1.5 text-xs font-bold",
            style.badgeClass,
          )}
        >
          {code}
        </span>
        <span className="text-xl leading-7 font-extrabold tabular-nums">{band.toFixed(1)}</span>
      </span>
      <span className="text-xs leading-4.5 font-medium text-muted-foreground">{name}</span>
      <span className="mt-auto block h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <span
          className={cn("block h-full rounded-full", style.solidBarClass)}
          style={{ width: `${getBandBarWidthPercent(band)}%` }}
        />
      </span>
    </button>
  );
}

/** Points at the lowest criterion. A fixed sentence, so it must not read like personal feedback. */
function MascotPointer({ result }: { result: GradingResult }) {
  const { t } = useTranslation(["results", "submission"]);
  const { criterion, band, isTieOfAll } = getLowestCriterion(result);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-mascot-soft-border bg-mascot-soft px-4 py-2.5 text-mascot-soft-foreground">
      <MeoCam pose="cheer" size={44} className="shrink-0" />
      <p className="text-sm leading-5.5">
        {t(isTieOfAll ? "results:mascot.allEqual" : "results:mascot.lowest", {
          criterion: t(`submission:grading.criteria.${criterion}`),
          band: band.toFixed(1),
        })}
      </p>
    </div>
  );
}

/** Overall band beside the four criteria. Each criterion opens its own feedback below. */
export function OverallBandSection({
  result,
  activeTab,
  onSelectCriterion,
  showMascot,
}: {
  result: GradingResult;
  activeTab: CriterionTabValue;
  onSelectCriterion: (tab: CriterionTabValue) => void;
  showMascot: boolean;
}) {
  const { t } = useTranslation(["common", "results"]);
  const band = result.overallBand.toFixed(1);

  return (
    <>
      <Card className="gap-5 p-5 @3xl:flex-row @3xl:items-center">
        <div className="flex items-center gap-4 @3xl:w-72 @3xl:shrink-0 @3xl:border-r @3xl:pr-5">
          <RadialScoreDisplay
            score={result.overallBand}
            label={t("results:overview.bandRing", { band })}
          />
          <div className="min-w-0 space-y-1">
            <h2 className="text-base leading-6 font-semibold">{t("common:grading.overall")}</h2>
            <p className="text-sm leading-5.5 font-semibold text-brand-soft-foreground">
              {t(`common:grading.bandLabel.${getBandLabelKey(result.overallBand)}`)}
            </p>
            <p className="text-xs leading-4.5 text-muted-foreground">
              {t("common:grading.overallBandDisclaimer")}
            </p>
          </div>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-2 gap-2.5 @3xl:grid-cols-4">
          {CRITERIA.map(({ criterion, code }) => {
            const tab = CRITERION_TAB_VALUE_BY_CRITERION[criterion];
            return (
              <CriterionCard
                key={criterion}
                criterion={criterion}
                code={code}
                band={result[criterion].band}
                isActive={activeTab === tab}
                onSelect={() => onSelectCriterion(tab)}
              />
            );
          })}
        </div>
      </Card>
      {showMascot && <MascotPointer result={result} />}
    </>
  );
}

function StrengthItemRow({ item }: { item: StrengthItem | string }) {
  if (typeof item === "string") return <li>{item}</li>;

  return (
    <li className="space-y-0.5">
      <p>{item.text}</p>
      {item.canUpgradeFurther && item.upgradeHint && (
        <p className="flex items-start gap-1.5 text-[0.8125rem] leading-5 text-brand-soft-foreground">
          <ArrowUpCircle className="mt-0.75 size-3.5 shrink-0" aria-hidden="true" />
          {item.upgradeHint}
        </p>
      )}
    </li>
  );
}

function SuggestionItemRow({ item }: { item: SuggestionItem | string }) {
  const { t } = useTranslation("results");
  if (typeof item === "string") return <li>{item}</li>;

  return (
    <li className="space-y-1.5">
      <p>{item.explanation}</p>
      <div className="flex flex-col gap-1 rounded-lg bg-muted px-3 py-2">
        <LabelledText label={t("errors.original")} className="text-danger-soft-foreground line-through">
          {item.problem}
        </LabelledText>
        <LabelledText label={t("errors.fix")} className="font-semibold text-success-soft-foreground">
          {item.fix}
        </LabelledText>
      </div>
    </li>
  );
}

function FeedbackList({
  label,
  icon,
  toneClassName,
  children,
}: {
  label: string;
  icon: ReactNode;
  toneClassName: string;
  children: ReactNode[];
}) {
  if (children.length === 0) return null;

  return (
    <div className="space-y-1.5">
      <h4
        className={cn(
          "flex items-center gap-2 text-sm leading-5.5 font-semibold [&_svg]:size-4 [&_svg]:shrink-0",
          toneClassName,
        )}
      >
        {icon}
        {label}
      </h4>
      <ul className="ml-6 space-y-2 text-sm leading-5.5 break-words">{children}</ul>
    </div>
  );
}

function ScoreDetail({
  title,
  score,
  criterion,
  inlineErrorItems,
  annotationModel,
  activeAnnotationId,
  requestedErrorId,
  onCardReady,
  onSelectError,
}: {
  title: string;
  score: CriteriaScore;
  criterion: InlineErrorCriterion;
  inlineErrorItems: EssayAnnotationItem[];
  annotationModel: EssayAnnotationModel | null;
  activeAnnotationId: string | null;
  requestedErrorId: string | null;
  onCardReady: (annotationId: string) => void;
  onSelectError: (item: EssayAnnotationItem) => void;
}) {
  const { t } = useTranslation("common");
  // Errors without a criterion, or whose quote is not in the essay, are not listed here;
  // "no errors" would be untrue while one of those could belong to this criterion.
  const hasNoErrors =
    annotationModel !== null &&
    annotationModel.items.every((item) => item.criterion && item.criterion !== criterion);

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base leading-6 font-semibold">{title}</h3>
          <span
            className={cn(
              "rounded-md px-2 py-0.5 text-sm font-bold tabular-nums",
              CRITERION_STYLES[criterion].badgeClass,
            )}
          >
            {score.band.toFixed(1)}
          </span>
        </div>
        <p className="text-sm leading-5.5 break-words">{score.description}</p>
      </div>

      <GradingSubCriteriaGrid subCriteria={score.subCriteria} />

      <CriteriaInlineErrors
        criterion={criterion}
        items={inlineErrorItems}
        activeAnnotationId={activeAnnotationId}
        requestedErrorId={requestedErrorId}
        onCardReady={onCardReady}
        onSelect={onSelectError}
      />
      {hasNoErrors && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground">
          {t("grading.criterionNav.empty")}
        </p>
      )}

      <FeedbackList
        label={t("grading.strengths")}
        icon={<CheckCircle2 aria-hidden="true" />}
        toneClassName="text-success-soft-foreground"
      >
        {score.strengths.map((item, index) => (
          <StrengthItemRow key={index} item={item} />
        ))}
      </FeedbackList>
      <FeedbackList
        label={t("grading.improvements")}
        icon={<AlertCircle aria-hidden="true" />}
        toneClassName="text-warning-soft-foreground"
      >
        {score.weaknesses.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </FeedbackList>
      <FeedbackList
        label={t("grading.suggestions")}
        icon={<TrendingUp aria-hidden="true" />}
        toneClassName="text-brand-soft-foreground"
      >
        {score.suggestions.map((item, index) => (
          <SuggestionItemRow key={index} item={item} />
        ))}
      </FeedbackList>
    </div>
  );
}

interface CriteriaTabsSectionProps {
  sectionRef: Ref<HTMLElement>;
  sectionId: string;
  result: GradingResult;
  inlineErrorItems: EssayAnnotationItem[];
  annotationModel: EssayAnnotationModel | null;
  activeTab: CriterionTabValue;
  activeAnnotationId: string | null;
  requestedErrorId: string | null;
  onCardReady: (annotationId: string) => void;
  onTabChange: (value: CriterionTabValue) => void;
  onSelectError: (item: EssayAnnotationItem) => void;
  className?: string;
}

export function CriteriaTabsSection({
  sectionRef,
  sectionId,
  result,
  inlineErrorItems,
  annotationModel,
  activeTab,
  activeAnnotationId,
  requestedErrorId,
  onCardReady,
  onTabChange,
  onSelectError,
  className,
}: CriteriaTabsSectionProps) {
  const { t } = useTranslation(["results", "submission"]);
  const headingId = useId();

  return (
    <section
      ref={sectionRef}
      id={sectionId}
      tabIndex={-1}
      aria-labelledby={headingId}
      className={cn("min-w-0 rounded-xl border bg-card px-5 py-4 shadow-xs outline-none", className)}
    >
      <h2 id={headingId} className="mb-3 text-base leading-6 font-semibold">
        {t("results:criteria.title")}
      </h2>
      <Tabs
        value={activeTab}
        onValueChange={(value) => onTabChange(value as CriterionTabValue)}
        className="w-full gap-4"
      >
        <TabsList className="-mx-1 w-[calc(100%+0.5rem)] max-w-none gap-1 border-0 bg-transparent p-1">
          {CRITERIA.map(({ criterion, code }) => {
            const count = inlineErrorItems.filter((item) => item.criterion === criterion).length;
            return (
              <TabsTrigger
                key={criterion}
                value={CRITERION_TAB_VALUE_BY_CRITERION[criterion]}
                aria-label={t("results:criteria.tabLabel", {
                  code,
                  criterion: t(`submission:grading.criteria.${criterion}`),
                  count,
                })}
                className={cn("shrink-0 px-2 pointer-coarse:min-h-11", CRITERION_STYLES[criterion].tabTriggerClass)}
              >
                {code}
                {count > 0 && (
                  <Badge variant="secondary" className="px-1.5 tabular-nums">
                    {count}
                  </Badge>
                )}
              </TabsTrigger>
            );
          })}
        </TabsList>
        {CRITERIA.map(({ criterion }) => (
          <TabsContent key={criterion} value={CRITERION_TAB_VALUE_BY_CRITERION[criterion]}>
            <ScoreDetail
              title={t(`submission:grading.criteria.${criterion}`)}
              score={result[criterion]}
              criterion={criterion}
              inlineErrorItems={inlineErrorItems}
              annotationModel={annotationModel}
              activeAnnotationId={activeAnnotationId}
              requestedErrorId={requestedErrorId}
              onCardReady={onCardReady}
              onSelectError={onSelectError}
            />
          </TabsContent>
        ))}
      </Tabs>
    </section>
  );
}
