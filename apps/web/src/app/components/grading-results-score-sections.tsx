import { useTranslation } from "react-i18next";
import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, TrendingUp } from "lucide-react";
import type { GradingResult } from "../app-flow-store";
import { Badge } from "./ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { GradingSubCriteriaGrid } from "./grading-sub-criteria-grid";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { RadialScoreDisplay } from "./radial-score-display";

type CriteriaScore = GradingResult["taskResponse"];

function getBandColor(band: number): string {
  if (band >= 8) return "bg-green-500";
  if (band >= 7) return "bg-blue-500";
  if (band >= 6) return "bg-yellow-500";
  if (band >= 5) return "bg-orange-500";
  return "bg-red-500";
}

function getBandLabel(band: number, t: (key: string) => string): string {
  if (band >= 8) return t("grading.bandLabel.excellent");
  if (band >= 7) return t("grading.bandLabel.good");
  if (band >= 6) return t("grading.bandLabel.competent");
  if (band >= 5) return t("grading.bandLabel.modest");
  return t("grading.bandLabel.needsImprovement");
}

function CriteriaBar({ label, band }: { label: string; band: number }) {
  const percentage = (band / 9) * 100;

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm font-bold tabular-nums">{band.toFixed(1)}</span>
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-muted/50">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${getBandColor(band)}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function ScoreDetail({ title, score }: { title: string; score: CriteriaScore }) {
  const { t } = useTranslation("common");

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-lg">{title}</CardTitle>
          <Badge variant="secondary" className="px-3 py-1 text-lg">
            {score.band.toFixed(1)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <GradingSubCriteriaGrid subCriteria={score.subCriteria} />
        <p className="text-sm text-muted-foreground">{score.description}</p>
        <ScoreList
          items={score.strengths}
          label={t("grading.strengths")}
          icon={<CheckCircle2 className="h-4 w-4" />}
          className="text-green-600"
        />
        <ScoreList
          items={score.weaknesses}
          label={t("grading.improvements")}
          icon={<AlertCircle className="h-4 w-4" />}
          className="text-orange-600"
        />
        <ScoreList
          items={score.suggestions}
          label={t("grading.suggestions")}
          icon={<TrendingUp className="h-4 w-4" />}
          className="text-blue-600"
        />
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

export function OverallBandSection({ result }: { result: GradingResult }) {
  const { t } = useTranslation(["common", "submission"]);

  return (
    <Card className="h-full">
      <CardContent className="pt-6">
        <div className="flex flex-col items-center gap-6 md:flex-row md:items-center">
          <div className="flex shrink-0 flex-col items-center gap-1">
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
          </div>
          <div className="w-full flex-1 space-y-4">
            <CriteriaBar label={t("submission:grading.criteria.taskResponse")} band={result.taskResponse.band} />
            <CriteriaBar label={t("submission:grading.criteria.coherenceCohesion")} band={result.coherenceCohesion.band} />
            <CriteriaBar label={t("submission:grading.criteria.lexicalResource")} band={result.lexicalResource.band} />
            <CriteriaBar label={t("submission:grading.criteria.grammaticalRange")} band={result.grammaticalRange.band} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export function CriteriaTabsSection({ result }: { result: GradingResult }) {
  const { t } = useTranslation("submission");

  return (
    <section className="space-y-3 xl:col-span-2">
      <Tabs defaultValue="taskResponse" className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 md:grid-cols-4">
          <TabsTrigger value="taskResponse" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">
            {t("grading.criteria.taskResponse")}
          </TabsTrigger>
          <TabsTrigger value="coherence" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">
            {t("grading.criteria.coherenceCohesion")}
          </TabsTrigger>
          <TabsTrigger value="lexical" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">
            {t("grading.criteria.lexicalResource")}
          </TabsTrigger>
          <TabsTrigger value="grammar" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">
            {t("grading.criteria.grammaticalRange")}
          </TabsTrigger>
        </TabsList>
        <TabsContent value="taskResponse" className="mt-4">
          <ScoreDetail title={t("grading.criteria.taskResponse")} score={result.taskResponse} />
        </TabsContent>
        <TabsContent value="coherence" className="mt-4">
          <ScoreDetail title={t("grading.criteria.coherenceCohesion")} score={result.coherenceCohesion} />
        </TabsContent>
        <TabsContent value="lexical" className="mt-4">
          <ScoreDetail title={t("grading.criteria.lexicalResource")} score={result.lexicalResource} />
        </TabsContent>
        <TabsContent value="grammar" className="mt-4">
          <ScoreDetail title={t("grading.criteria.grammaticalRange")} score={result.grammaticalRange} />
        </TabsContent>
      </Tabs>
    </section>
  );
}
