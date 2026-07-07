import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Progress } from "./ui/progress";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line, Legend } from "recharts";
import { TrendingDown, TrendingUp, Target, AlertTriangle, Loader2, Minus } from "lucide-react";
import { trackingProgressQueryOptions } from "../server-state-query-options";
import type { CriterionErrorBreakdownItem, TrackingCriterion } from "@writebuddy/contracts";

const CRITERION_ORDER: TrackingCriterion[] = [
  "taskResponse",
  "coherenceCohesion",
  "lexicalResource",
  "grammaticalRange",
];

function TrendIndicator({ trend }: { trend: "up" | "down" | "stable" }) {
  if (trend === "up") {
    return (
      <span className="flex items-center gap-1 text-red-600" aria-label="trending up">
        <TrendingUp className="w-4 h-4" aria-hidden="true" />
      </span>
    );
  }
  if (trend === "down") {
    return (
      <span className="flex items-center gap-1 text-green-600" aria-label="trending down">
        <TrendingDown className="w-4 h-4" aria-hidden="true" />
      </span>
    );
  }
  return (
    <span className="flex items-center gap-1 text-yellow-600" aria-label="stable">
      <Minus className="w-4 h-4" aria-hidden="true" />
    </span>
  );
}

function CriterionErrorCard({
  item,
  maxCount,
}: {
  item: CriterionErrorBreakdownItem;
  maxCount: number;
}) {
  const { t } = useTranslation("tracking");
  const relativeProgress = maxCount > 0 ? (item.count / maxCount) * 100 : 0;

  return (
    <div className="space-y-2 p-4 rounded-lg border bg-card">
      <div className="flex items-center justify-between">
        <span className="font-medium text-sm">{t(`criteria.${item.criterion}`)}</span>
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground text-sm">
            {t("errors.count", { count: item.count })}
          </span>
          <TrendIndicator trend={item.trend} />
        </div>
      </div>
      <Progress value={relativeProgress} className="h-2" />
      {item.topCategories.length > 0 && (
        <div className="flex flex-wrap gap-1 pt-1">
          {item.topCategories.map((cat) => (
            <Badge key={cat.category} variant="secondary" className="text-xs">
              {cat.category} ({cat.count})
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}

export function ErrorTracking() {
  const { t } = useTranslation("tracking");
  const { data, isLoading, error } = useQuery(trackingProgressQueryOptions());

  if (isLoading) {
    return (
      <div className="w-full max-w-6xl mx-auto flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="w-full max-w-6xl mx-auto flex items-center justify-center py-20">
        <p className="text-destructive">{t("error")}</p>
      </div>
    );
  }

  if (data.totalSubmissions === 0) {
    return (
      <div className="w-full max-w-6xl mx-auto flex flex-col items-center justify-center py-20 space-y-4">
        <Target className="w-16 h-16 text-muted-foreground" />
        <h3 className="text-xl font-semibold">{t("empty.title")}</h3>
        <p className="text-muted-foreground text-center max-w-md">{t("empty.desc")}</p>
      </div>
    );
  }

  const progressData = data.bandHistory.map((h) => ({
    essay: new Date(h.date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    band: h.band,
  }));

  // Build time-series rows keyed by date; criteriaProgress is ordered same as CRITERION_ORDER
  const allDates = Array.from(
    new Set(data.criteriaProgress.flatMap((c) => c.submissions.map((s) => s.date)))
  ).sort();

  const criteriaLineData = allDates.map((date) => {
    const row: Record<string, string | number> = {
      date: new Date(date).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
    };
    // match by position — criteriaProgress[i] corresponds to CRITERION_ORDER[i]
    data.criteriaProgress.forEach((c, i) => {
      const key = CRITERION_ORDER[i];
      if (!key) return;
      const submission = c.submissions.find((s) => s.date === date);
      if (submission) row[key] = submission.band;
    });
    return row;
  });

  const criterionColors: Record<string, string> = {
    taskResponse: "#8884d8",
    coherenceCohesion: "#82ca9d",
    lexicalResource: "#ffc658",
    grammaticalRange: "#ff7c7c",
  };

  // Sort criterion breakdown in canonical order for display
  const orderedBreakdown = CRITERION_ORDER.map(
    (criterion) =>
      data.criterionErrorBreakdown.find((item) => item.criterion === criterion) ?? {
        criterion,
        count: 0,
        percentage: 0,
        trend: "stable" as const,
        topCategories: [],
      },
  );

  const maxCriterionCount = Math.max(...orderedBreakdown.map((item) => item.count), 1);
  const topCriterion = orderedBreakdown.reduce((best, item) =>
    item.count > best.count ? item : best,
  );

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">{t("title")}</h2>
          <p className="text-muted-foreground">{t("subtitle")}</p>
        </div>
        <Badge variant="secondary" className="text-lg px-4 py-2">
          {t("stats.essaysAnalyzed", { count: data.totalSubmissions })}
        </Badge>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">{t("stats.overallProgress")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{data.overallBand ?? "—"}</div>
              {data.bandImprovement !== 0 && (
                <div
                  className={`flex items-center text-sm ${data.bandImprovement > 0 ? "text-green-600" : "text-red-600"}`}
                >
                  {data.bandImprovement > 0 ? (
                    <TrendingUp className="w-4 h-4 mr-1" />
                  ) : (
                    <TrendingDown className="w-4 h-4 mr-1" />
                  )}
                  {data.bandImprovement > 0 ? "+" : ""}
                  {data.bandImprovement.toFixed(1)}{" "}
                  {t("stats.fromStart", { value: "" }).replace(" ", "")}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">{t("stats.errorsFixed")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{data.totalErrors}</div>
              {data.errorReduction !== 0 && (
                <div
                  className={`flex items-center text-sm ${data.errorReduction > 0 ? "text-green-600" : "text-red-600"}`}
                >
                  <TrendingDown className="w-4 h-4 mr-1" />
                  {data.errorReduction > 0
                    ? `-${Math.round(data.errorReduction)}% reduction`
                    : `increased by ${Math.abs(Math.round(data.errorReduction))}%`}
                </div>
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium">{t("stats.targetBand")}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-baseline gap-2">
              <div className="text-3xl font-bold">{data.targetBand ?? "—"}</div>
              {data.targetBand && (
                <div className="flex items-center text-blue-600 text-sm">
                  <Target className="w-4 h-4 mr-1" />
                  {t("stats.complete", { pct: Math.round(data.targetProgress) })}
                </div>
              )}
            </div>
            {data.targetBand && <Progress value={data.targetProgress} className="mt-2" />}
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="errors" className="w-full">
        <TabsList>
          <TabsTrigger value="errors">{t("tabs.errors")}</TabsTrigger>
          <TabsTrigger value="progress">{t("tabs.progress")}</TabsTrigger>
          <TabsTrigger value="criteria">{t("tabs.criteria")}</TabsTrigger>
        </TabsList>

        <TabsContent value="errors" className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {orderedBreakdown.map((item) => (
              <CriterionErrorCard
                key={item.criterion}
                item={item}
                maxCount={maxCriterionCount}
              />
            ))}
          </div>
        </TabsContent>

        <TabsContent value="progress">
          <Card>
            <CardHeader>
              <CardTitle>{t("charts.bandProgress")}</CardTitle>
              <CardDescription>{t("charts.bandProgressDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <LineChart data={progressData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="essay" />
                  <YAxis domain={[4, 9]} />
                  <Tooltip />
                  <Legend />
                  <Line
                    type="monotone"
                    dataKey="band"
                    stroke="#8884d8"
                    strokeWidth={2}
                    name="Band Score"
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="criteria">
          <Card>
            <CardHeader>
              <CardTitle>{t("charts.criteriaProgress")}</CardTitle>
              <CardDescription>{t("charts.criteriaProgressDesc")}</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={350}>
                <LineChart data={criteriaLineData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis domain={[4, 9]} />
                  <Tooltip />
                  <Legend />
                  {CRITERION_ORDER.map((criterion) => (
                    <Line
                      key={criterion}
                      type="monotone"
                      dataKey={criterion}
                      stroke={criterionColors[criterion]}
                      strokeWidth={2}
                      name={t(`criteria.${criterion}`)}
                      connectNulls
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {topCriterion.count > 0 && (
        <Card className="bg-blue-50 dark:bg-blue-950 border-blue-200 dark:border-blue-800">
          <CardHeader>
            <CardTitle className="text-blue-900 dark:text-blue-100">
              {t("nextSteps.title")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-orange-600 mt-0.5 flex-shrink-0" />
              <div>
                <div className="font-medium text-blue-900 dark:text-blue-100">
                  {t("nextSteps.focusOn", {
                    category: t(`criteria.${topCriterion.criterion}`),
                  })}
                </div>
                <div className="text-sm text-blue-700 dark:text-blue-300">
                  {topCriterion.trend === "up"
                    ? t("nextSteps.trendUp")
                    : topCriterion.trend === "down"
                      ? t("nextSteps.trendDown")
                      : t("nextSteps.trendStable")}
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
