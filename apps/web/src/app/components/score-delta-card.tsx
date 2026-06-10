import { useTranslation } from "react-i18next";
import { TrendingUp } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import type { GradingResult } from "../app-flow-store";

function DeltaBadge({ delta }: { delta: number }) {
  if (delta > 0) return <span className="text-green-600 font-bold">↑{delta.toFixed(1)}</span>;
  if (delta < 0) return <span className="text-destructive font-bold">↓{Math.abs(delta).toFixed(1)}</span>;
  return <span className="text-muted-foreground font-bold">—</span>;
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
    <Card className="border-primary/30 bg-primary/5">
      <CardHeader className="pb-2">
        <CardTitle className="text-sm font-medium flex items-center gap-2">
          <TrendingUp className="w-4 h-4 text-primary" />
          {t('grading.revisionComparison')}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {criteria.map(({ label, prev, curr }) => (
            <div key={label} className="text-center space-y-1">
              <div className="text-xs text-muted-foreground">{label}</div>
              <div className="text-sm tabular-nums">
                <span className="text-muted-foreground">{prev.toFixed(1)}</span>
                <span className="mx-1 text-muted-foreground">→</span>
                <span className="font-bold">{curr.toFixed(1)}</span>
              </div>
              <DeltaBadge delta={+(curr - prev).toFixed(1)} />
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
