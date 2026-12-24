import { useTranslation } from "react-i18next";
import { Card } from "./ui/card";
import type { GradingResult } from "../app-flow-store";

function DeltaBadge({ delta }: { delta: number }) {
  if (delta > 0) return <span className="font-bold text-success-soft-foreground">↑{delta.toFixed(1)}</span>;
  if (delta < 0) return <span className="font-bold text-danger-soft-foreground">↓{Math.abs(delta).toFixed(1)}</span>;
  return <span className="font-bold text-muted-foreground">—</span>;
}

interface ScoreDeltaCardProps {
  previous: GradingResult;
  current: GradingResult;
}

export function ScoreDeltaCard({ previous, current }: ScoreDeltaCardProps) {
  const { t } = useTranslation('common');

  const criteria = [
    { label: t('grading.criteria.overall'), prev: previous.overallBand, curr: current.overallBand },
    { label: t('grading.criteria.taskResponse'), prev: previous.taskResponse.band, curr: current.taskResponse.band },
    { label: t('grading.criteria.coherence'), prev: previous.coherenceCohesion.band, curr: current.coherenceCohesion.band },
    { label: t('grading.criteria.lexical'), prev: previous.lexicalResource.band, curr: current.lexicalResource.band },
    { label: t('grading.criteria.grammar'), prev: previous.grammaticalRange.band, curr: current.grammaticalRange.band },
  ];

  return (
    <Card className="gap-3 px-5 py-4">
      <h2 className="text-base leading-6 font-semibold">{t('grading.revisionComparison')}</h2>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-3 lg:grid-cols-5">
        {criteria.map(({ label, prev, curr }) => (
          <div key={label}>
            <dt className="text-xs leading-4.5 text-muted-foreground">{label}</dt>
            <dd className="flex items-baseline gap-1.5 text-sm tabular-nums">
              <span className="text-muted-foreground">{prev.toFixed(1)}</span>
              <span className="text-muted-foreground">→</span>
              <span className="font-bold">{curr.toFixed(1)}</span>
              <DeltaBadge delta={+(curr - prev).toFixed(1)} />
            </dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}
