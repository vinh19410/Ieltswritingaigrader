import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import { ArrowRight, Minus, TrendingDown, TrendingUp } from "lucide-react";
import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { CriterionErrorBreakdownItem, TrackingCriterion, TrackingProgressResponse } from "@writebuddy/contracts";
import { submissionsQueryOptions, trackingProgressQueryOptions } from "../server-state-query-options";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { PageHeader } from "./page-header";
import { getWeakestCriterion } from "./question-stats-strip";
import { SubmissionHistoryRows } from "./submission-history-list";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Progress } from "./ui/progress";
import { Skeleton } from "./ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { cn } from "./ui/utils";

type MarkerShape = "circle" | "square" | "triangle" | "diamond";

/** Each criterion has its own colour and its own marker, so the lines never rely on colour alone. */
const CRITERIA = [
  { key: "taskResponse", badge: "tr", color: "var(--chart-1)", marker: "circle" },
  { key: "coherenceCohesion", badge: "cc", color: "var(--chart-2)", marker: "square" },
  { key: "lexicalResource", badge: "lr", color: "var(--chart-3)", marker: "triangle" },
  { key: "grammaticalRange", badge: "gra", color: "var(--chart-4)", marker: "diamond" },
] as const satisfies readonly { key: TrackingCriterion; badge: string; color: string; marker: MarkerShape }[];

const RECENT_ESSAYS = 5;
const CARD = "rounded-xl border bg-card p-4 shadow-xs sm:p-5";

const dateLocale = (language: string) => (language.startsWith("en") ? "en-US" : "vi-VN");

export function ErrorTracking() {
  const { t } = useTranslation("tracking");
  const { data, isError, isFetching, refetch } = useQuery(trackingProgressQueryOptions());

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("subtitle")} />
      {data ? (
        data.totalSubmissions === 0 ? (
          <EmptyState
            title={t("empty.title")}
            description={t("empty.desc")}
            action={
              <Button asChild>
                <Link to="/questions">{t("empty.action")}</Link>
              </Button>
            }
          />
        ) : (
          <ProgressOverview data={data} />
        )
      ) : isError ? (
        <ErrorState
          title={t("error")}
          description={t("errorDesc")}
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : (
        <div aria-busy="true" className="space-y-5">
          <span className="sr-only">{t("loading")}</span>
          <div className={TILE_GRID}>
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-26 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-96 rounded-xl" />
        </div>
      )}
    </div>
  );
}

function ProgressOverview({ data }: { data: TrackingProgressResponse }) {
  const { t } = useTranslation("tracking");

  return (
    <>
      <StatTiles data={data} />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,0.75fr)]">
        <section className={cn(CARD, "min-w-0")}>
          <Tabs defaultValue="progress" className="gap-4">
            <TabsList className="w-full">
              {(["progress", "criteria", "errors"] as const).map((tab) => (
                <TabsTrigger key={tab} value={tab} className="px-1.5 text-xs whitespace-normal sm:px-3.5 sm:text-sm">
                  {t(`tabs.${tab}`)}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="progress">
              <BandChart data={data} />
            </TabsContent>
            <TabsContent value="criteria">
              <CriteriaChart data={data} />
            </TabsContent>
            <TabsContent value="errors">
              <CriterionErrors breakdown={data.criterionErrorBreakdown} />
            </TabsContent>
          </Tabs>
        </section>
        <NextStep breakdown={data.criterionErrorBreakdown} />
      </div>

      <RecentEssays />
    </>
  );
}

const TILE_GRID = "grid grid-cols-1 gap-3 min-[480px]:grid-cols-2 xl:grid-cols-4";

function StatTiles({ data }: { data: TrackingProgressResponse }) {
  const { t } = useTranslation("tracking");
  const topError = data.errorBreakdown[0];
  const errorChange = Math.round(data.errorReduction);

  return (
    <section aria-label={t("stats.label")} className={TILE_GRID}>
      <Tile label={t("stats.latestBand")}>
        <TileValue>{data.overallBand?.toFixed(1) ?? "–"}</TileValue>
        <BandChange change={data.bandImprovement} essays={data.totalSubmissions} />
      </Tile>

      <Tile label={t("stats.targetProgress")}>
        {data.targetBand === null ? (
          <>
            <TileValue>{t("stats.targetUnset")}</TileValue>
            <Link to="/profile" className="w-fit text-sm font-semibold text-primary underline-offset-4 hover:underline">
              {t("stats.setTarget")}
            </Link>
          </>
        ) : (
          <>
            <TileValue>{Math.round(data.targetProgress)}%</TileValue>
            <Progress value={data.targetProgress} aria-label={t("stats.targetProgress")} className="h-1.5" />
            <TileNote>{t("stats.target", { band: data.targetBand.toFixed(1) })}</TileNote>
          </>
        )}
      </Tile>

      <Tile label={t("stats.topError")}>
        {topError ? (
          <>
            <p className="line-clamp-2 text-base leading-6 font-bold wrap-anywhere">{topError.category}</p>
            <div className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
              <span className="tabular-nums">{t("errors.count", { count: topError.count })}</span>
              <TrendIndicator trend={topError.trend} />
            </div>
          </>
        ) : (
          <TileValue>{t("stats.noErrors")}</TileValue>
        )}
      </Tile>

      <Tile label={t("stats.essays")}>
        <TileValue>{data.totalSubmissions}</TileValue>
        <TileNote>{t("errors.count", { count: data.totalErrors })}</TileNote>
        {errorChange !== 0 ? (
          <TileNote className={errorChange > 0 ? "text-success-soft-foreground" : "text-danger-soft-foreground"}>
            {t(errorChange > 0 ? "stats.errorsPerEssayDown" : "stats.errorsPerEssayUp", { pct: Math.abs(errorChange) })}
          </TileNote>
        ) : null}
      </Tile>
    </section>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-h-26 min-w-0 flex-col gap-1 rounded-xl border bg-card px-4 py-3.5 shadow-xs">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function TileValue({ children }: { children: ReactNode }) {
  return <p className="text-2xl leading-8 font-extrabold tabular-nums">{children}</p>;
}

function TileNote({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-xs leading-4.5 text-muted-foreground", className)}>{children}</p>;
}

/** A higher band is good, the opposite of a rising error count. */
function BandChange({ change, essays }: { change: number; essays: number }) {
  const { t } = useTranslation("tracking");
  if (essays < 2) return <TileNote>{t("stats.firstEssay")}</TileNote>;
  if (change === 0) return <TileNote>{t("stats.sameAsStart")}</TileNote>;

  const Icon = change > 0 ? TrendingUp : TrendingDown;
  return (
    <p
      className={cn(
        "flex items-center gap-1 text-xs leading-4.5 font-semibold",
        change > 0 ? "text-success-soft-foreground" : "text-danger-soft-foreground",
      )}
    >
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t("stats.fromStart", { value: `${change > 0 ? "+" : ""}${change.toFixed(1)}` })}
    </p>
  );
}

const TREND = {
  up: { icon: TrendingUp, className: "text-danger-soft-foreground" },
  down: { icon: TrendingDown, className: "text-success-soft-foreground" },
  stable: { icon: Minus, className: "text-muted-foreground" },
} as const;

/** Trend of an error count: rising is bad. */
export function TrendIndicator({ trend }: { trend: CriterionErrorBreakdownItem["trend"] }) {
  const { t } = useTranslation("tracking");
  const { icon: Icon, className } = TREND[trend];
  return (
    <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", className)}>
      <Icon aria-hidden="true" className="size-4 shrink-0" />
      {t(`trend.${trend}`)}
    </span>
  );
}

type Series = { key: string; name: string; color: string; marker: MarkerShape };
type Point = { id: string; tick: string; fullDate: string } & Record<string, string | number | undefined>;

function toPoint(date: string, language: string): Point {
  const day = new Date(date);
  const locale = dateLocale(language);
  return {
    id: date,
    tick: day.toLocaleDateString(locale, { day: "numeric", month: language.startsWith("en") ? "short" : "numeric" }),
    fullDate: day.toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }),
  };
}

function BandChart({ data }: { data: TrackingProgressResponse }) {
  const { t, i18n } = useTranslation("tracking");
  return (
    <TrendChart
      title={t("charts.bandProgress")}
      description={t("charts.bandProgressDesc")}
      points={data.bandHistory.map(({ date, band }) => ({ ...toPoint(date, i18n.language), band }))}
      series={[{ key: "band", name: t("charts.overall"), color: "var(--chart-5)", marker: "circle" }]}
      target={data.targetBand}
    />
  );
}

function CriteriaChart({ data }: { data: TrackingProgressResponse }) {
  const { t, i18n } = useTranslation("tracking");
  const dates = [...new Set(data.criteriaProgress.flatMap((c) => c.submissions.map((s) => s.date)))].sort();
  const points = dates.map((date) => {
    const point = toPoint(date, i18n.language);
    // The API sends the criteria in this fixed order; their names are display text, not keys.
    CRITERIA.forEach(({ key }, i) => {
      point[key] = data.criteriaProgress[i]?.submissions.find((s) => s.date === date)?.band;
    });
    return point;
  });

  return (
    <TrendChart
      title={t("charts.criteriaProgress")}
      description={t("charts.criteriaProgressDesc")}
      points={points}
      series={CRITERIA.map(({ key, color, marker }) => ({ key, color, marker, name: t(`criteria.${key}`) }))}
      target={null}
    />
  );
}

const TICK = { fill: "var(--muted-foreground)", fontSize: 12 };

/** Colours are passed as CSS variables, never read in JS, so the chart follows the theme while open. */
function TrendChart({
  title,
  description,
  points,
  series,
  target,
}: {
  title: string;
  description: string;
  points: Point[];
  series: Series[];
  target: number | null;
}) {
  const { t } = useTranslation("tracking");
  const bands = points.flatMap((point) => series.map(({ key }) => point[key])).filter((v) => typeof v === "number");
  const lowest = Math.max(0, Math.min(4, ...[...bands, target ?? 4].map(Math.floor)));
  const ticks = Array.from({ length: 9 - lowest + 1 }, (_, i) => lowest + i);

  return (
    <div className="space-y-4">
      <div className="space-y-0.5">
        <h2 className="text-base leading-6 font-semibold">{title}</h2>
        <p className="text-sm text-muted-foreground">{description}</p>
      </div>

      <div aria-hidden="true" className="space-y-3">
        <ResponsiveContainer width="100%" height={280}>
          <LineChart data={points} margin={{ top: 12, right: 16, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="id"
              tickFormatter={(id: string) => points.find((point) => point.id === id)?.tick ?? ""}
              tick={TICK}
              tickLine={false}
              axisLine={{ stroke: "var(--border-strong)" }}
              tickMargin={8}
              minTickGap={16}
              padding={{ left: 16, right: 16 }}
            />
            <YAxis domain={[lowest, 9]} ticks={ticks} tick={TICK} tickLine={false} axisLine={false} width={28} />
            <Tooltip
              isAnimationActive={false}
              cursor={{ stroke: "var(--border-strong)" }}
              contentStyle={{
                background: "var(--popover)",
                border: "1px solid var(--border)",
                borderRadius: 8,
                color: "var(--popover-foreground)",
                fontSize: 13,
              }}
              itemStyle={{ color: "var(--popover-foreground)" }}
              labelFormatter={(id: string) => points.find((point) => point.id === id)?.fullDate ?? ""}
              formatter={(value: number) => value.toFixed(1)}
            />
            {target !== null ? (
              <ReferenceLine
                y={target}
                stroke="var(--success-soft-foreground)"
                strokeWidth={1.5}
                strokeDasharray="6 5"
                label={{
                  value: t("charts.target", { band: target.toFixed(1) }),
                  position: target > 8 ? "insideTopLeft" : "insideBottomLeft",
                  fill: "var(--success-soft-foreground)",
                  fontSize: 12,
                  fontWeight: 600,
                }}
              />
            ) : null}
            {series.map(({ key, name, color, marker }) => (
              <Line
                key={key}
                type="linear"
                dataKey={key}
                name={name}
                stroke={color}
                strokeWidth={2.5}
                connectNulls
                isAnimationActive={false}
                activeDot={{ r: 6, fill: color, stroke: "var(--card)" }}
                dot={({ key: dotKey, cx, cy }: { key?: string; cx?: number; cy?: number }) =>
                  typeof cx === "number" && typeof cy === "number" ? (
                    <Marker key={dotKey} shape={marker} cx={cx} cy={cy} color={color} />
                  ) : (
                    <g key={dotKey} />
                  )
                }
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
        {series.length > 1 ? (
          <ul className="flex flex-wrap justify-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
            {series.map(({ key, name, color, marker }) => (
              <li key={key} className="flex items-center gap-1.5">
                <svg viewBox="0 0 14 14" className="size-3.5 shrink-0">
                  <Marker shape={marker} cx={7} cy={7} color={color} />
                </svg>
                {name}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="sr-only">
        <table>
          <caption>
            {title}
            {target !== null ? `. ${t("charts.target", { band: target.toFixed(1) })}` : ""}
          </caption>
          <thead>
            <tr>
              <th scope="col">{t("charts.date")}</th>
              {series.map(({ key, name }) => (
                <th key={key} scope="col">
                  {name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {points.map((point, i) => (
              <tr key={`${point.id}-${i}`}>
                <th scope="row">{point.fullDate}</th>
                {series.map(({ key }) => {
                  const band = point[key];
                  return <td key={key}>{typeof band === "number" ? band.toFixed(1) : "–"}</td>;
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function Marker({ shape, cx, cy, color }: { shape: MarkerShape; cx: number; cy: number; color: string }) {
  const paint = { fill: color, stroke: "var(--card)", strokeWidth: 1.5 };
  switch (shape) {
    case "circle":
      return <circle cx={cx} cy={cy} r={5} {...paint} />;
    case "square":
      return <rect x={cx - 4.5} y={cy - 4.5} width={9} height={9} {...paint} />;
    case "triangle":
      return <path d={`M${cx} ${cy - 6}L${cx + 6} ${cy + 5}H${cx - 6}Z`} {...paint} />;
    case "diamond":
      return <path d={`M${cx} ${cy - 6.5}L${cx + 6.5} ${cy}L${cx} ${cy + 6.5}L${cx - 6.5} ${cy}Z`} {...paint} />;
  }
}

function CriterionErrors({ breakdown }: { breakdown: CriterionErrorBreakdownItem[] }) {
  const { t } = useTranslation("tracking");
  const items = CRITERIA.map(
    ({ key, badge }) =>
      ({
        badge,
        ...(breakdown.find((item) => item.criterion === key) ?? {
          criterion: key,
          count: 0,
          percentage: 0,
          trend: "stable" as const,
          topCategories: [],
        }),
      }),
  );
  const highest = Math.max(...items.map((item) => item.count), 1);

  return (
    <ul className="grid gap-3 md:grid-cols-2">
      {items.map((item) => {
        const name = t(`criteria.${item.criterion}`);
        return (
          <li key={item.criterion} className="min-w-0 space-y-2.5 rounded-lg border p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Badge variant={item.badge}>{name}</Badge>
              <TrendIndicator trend={item.trend} />
            </div>
            <Progress value={(item.count / highest) * 100} aria-hidden="true" />
            <p className="flex flex-wrap justify-between gap-x-3 text-xs text-muted-foreground tabular-nums">
              <span className="font-semibold text-foreground">{t("errors.count", { count: item.count })}</span>
              <span>{t("errors.share", { pct: Math.round(item.percentage) })}</span>
            </p>
            {item.topCategories.length > 0 ? (
              <ul className="flex flex-wrap gap-1.5">
                {item.topCategories.map(({ category, count }) => (
                  <li key={category} className="max-w-full">
                    <Badge variant="secondary" className="max-w-full whitespace-normal wrap-anywhere">
                      {category} ({count})
                    </Badge>
                  </li>
                ))}
              </ul>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

const NEXT_STEP_TEXT = { up: "nextSteps.trendUp", down: "nextSteps.trendDown", stable: "nextSteps.trendStable" } as const;

function NextStep({ breakdown }: { breakdown: CriterionErrorBreakdownItem[] }) {
  const { t } = useTranslation("tracking");
  const weakest = getWeakestCriterion(breakdown);

  return (
    <section className={cn(CARD, "space-y-4 border-brand-soft-border bg-brand-soft")}>
      <h2 className="text-base leading-6 font-semibold text-brand-soft-foreground">{t("nextSteps.title")}</h2>
      <div className="space-y-1.5">
        <p className="font-semibold">
          {weakest
            ? t("nextSteps.focusOn", { category: t(`criteria.${weakest.criterion}`) })
            : t("nextSteps.noErrors")}
        </p>
        <p className="text-sm leading-5.5">{t(weakest ? NEXT_STEP_TEXT[weakest.trend] : "nextSteps.noErrorsDesc")}</p>
      </div>
      <Button asChild className="w-full sm:w-auto">
        <Link to="/questions">
          {t("nextSteps.write")}
          <ArrowRight aria-hidden="true" />
        </Link>
      </Button>
    </section>
  );
}

function RecentEssays() {
  const { t } = useTranslation("tracking");
  const { data, isError, isFetching, refetch } = useQuery(submissionsQueryOptions(1, RECENT_ESSAYS));

  return (
    <section aria-labelledby="recent-essays" className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <h2 id="recent-essays" className="text-base leading-6 font-semibold">
          {t("recent.title")}
        </h2>
        <Button asChild variant="link" size="sm" className="px-0">
          <Link to="/submissions">{t("recent.viewAll")}</Link>
        </Button>
      </div>
      {data ? (
        data.items.length > 0 ? (
          <SubmissionHistoryRows items={data.items} />
        ) : (
          <p className="text-sm text-muted-foreground">{t("recent.empty")}</p>
        )
      ) : isError ? (
        <ErrorState title={t("recent.error")} onRetry={() => void refetch()} isRetrying={isFetching} headingLevel={3} />
      ) : (
        <div aria-busy="true" className="space-y-2.5">
          <span className="sr-only">{t("loading")}</span>
          {Array.from({ length: 3 }, (_, i) => (
            <Skeleton key={i} className="h-21 rounded-xl" />
          ))}
        </div>
      )}
    </section>
  );
}
