import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useTranslation } from "react-i18next";
import type { CriterionErrorBreakdownItem, TrackingCriterion } from "@writebuddy/contracts";
import { useHasActiveSubscription } from "../hooks/use-has-active-subscription";
import { usePaywallDisabled } from "../hooks/use-paywall-disabled";
import { formatQuotaReset } from "../quota-reset-format";
import {
  quotaQueryOptions,
  trackingProgressQueryOptions,
  userSettingsQueryOptions,
} from "../server-state-query-options";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Skeleton } from "./ui/skeleton";
import { cn } from "./ui/utils";

const CRITERION_BADGE = {
  taskResponse: "tr",
  coherenceCohesion: "cc",
  lexicalResource: "lr",
  grammaticalRange: "gra",
} as const satisfies Record<TrackingCriterion, string>;

/** The criterion with the most errors, or null while there are none to report. */
export function getWeakestCriterion(
  breakdown: CriterionErrorBreakdownItem[] = [],
): CriterionErrorBreakdownItem | null {
  return breakdown.reduce<CriterionErrorBreakdownItem | null>(
    (worst, item) => (item.count > (worst?.count ?? 0) ? item : worst),
    null,
  );
}

/**
 * Gradings left, target band and weakest criterion. Each tile loads and fails on its own, and
 * leaves out a figure the reply lacks rather than taking the question list down with it.
 */
export function QuestionStatsStrip() {
  const { t } = useTranslation("questions");

  return (
    <section
      aria-label={t("stats.label")}
      className="grid gap-3 sm:auto-cols-fr sm:grid-flow-col"
    >
      <GradingsTile />
      <TargetTile />
      <CriterionTile />
    </section>
  );
}

function GradingsTile() {
  const { t, i18n } = useTranslation("questions");
  const paywallDisabled = usePaywallDisabled();
  const hasActiveSubscription = useHasActiveSubscription();
  const isLimited = !paywallDisabled && !hasActiveSubscription;
  const { data, isError, isFetching, refetch } = useQuery({ ...quotaQueryOptions(), enabled: isLimited });

  if (!isLimited) return null;

  const label = t("stats.gradings.label");
  if (!data) {
    return <PendingTile label={label} isError={isError} isFetching={isFetching} onRetry={refetch} />;
  }

  const { time, date } = formatQuotaReset(data.resetAt, i18n.language);
  const when = `${time} ${date}`.trim();

  if (data.remaining <= 0) {
    return (
      <Tile label={label} className="border-danger-soft-border bg-danger-soft">
        <TileValue className="text-danger-soft-foreground">{t("stats.gradings.none")}</TileValue>
        <TileNote className="text-danger-soft-foreground">{t("stats.gradings.reopens", { when })}</TileNote>
      </Tile>
    );
  }

  const isLast = data.remaining === 1;
  return (
    <Tile label={label} className={isLast ? "border-warning-soft-border bg-warning-soft" : undefined}>
      <TileValue className={isLast ? "text-warning-soft-foreground" : undefined}>
        {t("stats.gradings.left", { remaining: data.remaining, total: data.total })}
      </TileValue>
      <TileNote className={isLast ? "text-warning-soft-foreground" : undefined}>
        {isLast ? t("stats.gradings.last") : t("stats.gradings.resets", { when })}
      </TileNote>
    </Tile>
  );
}

function TargetTile() {
  const { t } = useTranslation("questions");
  const { data: settings, isError, isFetching, refetch } = useQuery(userSettingsQueryOptions());
  const { data: progress, isPending: isProgressPending } = useQuery(trackingProgressQueryOptions());

  const label = t("stats.target.label");
  if (!settings) {
    return <PendingTile label={label} isError={isError} isFetching={isFetching} onRetry={refetch} />;
  }

  if (settings.targetBand == null) {
    return (
      <Tile label={label}>
        <TileValue>{t("stats.target.unset")}</TileValue>
        <Link to="/profile" className="w-fit text-sm font-semibold text-primary underline-offset-4 hover:underline">
          {t("stats.target.set")}
        </Link>
      </Tile>
    );
  }

  const currentBand = progress?.overallBand ?? settings.currentBand;
  return (
    <Tile label={label}>
      <TileValue>{t("stats.target.value", { band: settings.targetBand.toFixed(1) })}</TileValue>
      {currentBand != null ? (
        <TileNote>{t("stats.target.current", { band: currentBand.toFixed(1) })}</TileNote>
      ) : progress ? (
        <TileNote>{t("stats.target.noBandYet")}</TileNote>
      ) : isProgressPending ? (
        <Skeleton className="h-4 w-28" />
      ) : null}
    </Tile>
  );
}

function CriterionTile() {
  const { t } = useTranslation("questions");
  const { data, isError, isFetching, refetch } = useQuery(trackingProgressQueryOptions());

  const label = t("stats.criterion.label");
  if (!data) {
    return <PendingTile label={label} isError={isError} isFetching={isFetching} onRetry={refetch} />;
  }

  const weakest = getWeakestCriterion(data.criterionErrorBreakdown);
  if (!weakest) return null;

  return (
    <Tile label={label}>
      <Badge variant={CRITERION_BADGE[weakest.criterion]} className="my-0.5">
        {t(`stats.criterion.${weakest.criterion}`)}
      </Badge>
      <TileNote>{t("stats.criterion.count", { count: weakest.count })}</TileNote>
    </Tile>
  );
}

/** Same height in every state, so the question list below never jumps. */
function Tile({
  label,
  className,
  busy,
  children,
}: {
  label: string;
  className?: string;
  busy?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      aria-busy={busy || undefined}
      className={cn("flex min-h-26 min-w-0 flex-col gap-1 rounded-xl border bg-card px-4 py-3.5 shadow-xs", className)}
    >
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      {children}
    </div>
  );
}

function TileValue({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-lg leading-7 font-bold tabular-nums", className)}>{children}</p>;
}

function TileNote({ className, children }: { className?: string; children: ReactNode }) {
  return <p className={cn("text-xs leading-4.5 text-muted-foreground", className)}>{children}</p>;
}

function PendingTile({
  label,
  isError,
  isFetching,
  onRetry,
}: {
  label: string;
  isError: boolean;
  isFetching: boolean;
  onRetry: () => unknown;
}) {
  const { t } = useTranslation(["questions", "shell"]);

  if (isError) {
    return (
      <Tile label={label}>
        <p className="text-sm text-danger-soft-foreground">{t("stats.error")}</p>
        <Button
          type="button"
          variant="link"
          size="sm"
          className="h-auto w-fit px-0"
          aria-label={`${t("shell:retry")}: ${label}`}
          disabled={isFetching}
          onClick={() => onRetry()}
        >
          {t("shell:retry")}
        </Button>
      </Tile>
    );
  }

  return (
    <Tile label={label} busy>
      <span className="sr-only">{t("stats.loading")}</span>
      <Skeleton className="h-7 w-24" />
      <Skeleton className="h-4 w-36 max-w-full" />
    </Tile>
  );
}
