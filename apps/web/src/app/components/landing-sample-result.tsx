import type { InlineErrorCriterion } from "@writebuddy/contracts";
import { useTranslation } from "react-i18next";
import { CRITERION_STYLES } from "./grading-inline-error-criterion-styles";
import { MeoCam } from "./meo-cam";
import { Badge } from "./ui/badge";
import { Card } from "./ui/card";
import { cn } from "./ui/utils";

type CriterionCode = "tr" | "cc" | "lr" | "gra";

// Written for this page. It is not a member's essay, and the badge next to the score says so.
const SAMPLE_OVERALL = 6.5;
const SAMPLE_SCORES: { code: CriterionCode; criterion: InlineErrorCriterion; band: number }[] = [
  { code: "tr", criterion: "taskResponse", band: 6.5 },
  { code: "cc", criterion: "coherenceCohesion", band: 6 },
  { code: "lr", criterion: "lexicalResource", band: 6.5 },
  { code: "gra", criterion: "grammaticalRange", band: 6.5 },
];

/** A made-up graded paragraph that shows what feedback looks like. */
export function LandingSampleResult({ id, className }: { id?: string; className?: string }) {
  const { t } = useTranslation("landing");

  return (
    <Card
      id={id}
      role="group"
      aria-label={`${t("sample.heading")}. ${t("sample.badge")}`}
      className={cn("gap-4 p-5 shadow-lg", className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-4">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base leading-6 font-semibold">{t("sample.heading")}</h2>
          <Badge variant="outline">{t("sample.task")}</Badge>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant="warning">{t("sample.badge")}</Badge>
          <Badge variant="brand" className="tabular-nums">
            <span className="sr-only">{t("sample.overall", { band: SAMPLE_OVERALL.toFixed(1) })}</span>
            <span aria-hidden="true">
              {t("sample.overallShort", { band: SAMPLE_OVERALL.toFixed(1) })}
            </span>
          </Badge>
        </div>
      </div>

      <p lang="en" className="rounded-lg bg-muted px-4 py-3.5 font-serif text-[0.9375rem] leading-7">
        Many people think that modern technology makes daily life{" "}
        <SampleMark criterion="lexicalResource">very complicated</SampleMark>, while others believe
        it <SampleMark criterion="grammaticalRange">bring many convenience</SampleMark> for families.
      </p>

      <div className="flex items-start gap-3">
        <MeoCam pose="point" size={56} className="shrink-0" />
        <ul aria-label={t("sample.notes")} className="min-w-0 flex-1 space-y-2.5">
          {(["lr", "gra"] as const).map((code) => (
            <li key={code} className="text-sm leading-5.5">
              <Badge variant={code} className="mr-2 align-middle">
                {code.toUpperCase()}
              </Badge>
              {t(`sample.${code}`)}
            </li>
          ))}
        </ul>
      </div>

      <dl aria-label={t("sample.scores")} className="grid grid-cols-4 gap-2">
        {SAMPLE_SCORES.map(({ code, criterion, band }) => (
          <div
            key={code}
            className={cn("rounded-sm px-2 py-2 text-center", CRITERION_STYLES[criterion].badgeClass)}
          >
            <dt className="text-xs font-semibold">
              <abbr title={t(`sample.criteria.${code}`)} className="no-underline">
                {code.toUpperCase()}
              </abbr>
            </dt>
            <dd className="text-lg leading-6 font-extrabold tabular-nums">{band.toFixed(1)}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

function SampleMark({
  criterion,
  children,
}: {
  criterion: InlineErrorCriterion;
  children: string;
}) {
  return (
    <mark className={cn("rounded-xs px-0.5", CRITERION_STYLES[criterion].highlightClass)}>
      {children}
    </mark>
  );
}
