import { useTranslation } from "react-i18next";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { CheckCircle2, AlertCircle, TrendingUp, ChevronsUpDown, Pencil, XCircle } from "lucide-react";
import { Button } from "./ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./ui/collapsible";
import { RadialScoreDisplay } from "./radial-score-display";
import { EssayAnnotationView, getUnmatchedErrors } from "./essay-annotation-view";
import { ScoreDeltaCard } from "./score-delta-card";
import type { GradingResult } from "../app-flow-store";

interface Score {
  band: number;
  description: string;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
}

interface GradingResultsProps {
  result: GradingResult;
  onNewEssay: () => void;
  onReviseEssay?: () => void;
  essayContent?: string;
  previousResult?: GradingResult | null;
}

function getBandColor(band: number) {
  if (band >= 8) return "bg-green-500";
  if (band >= 7) return "bg-blue-500";
  if (band >= 6) return "bg-yellow-500";
  if (band >= 5) return "bg-orange-500";
  return "bg-red-500";
}

function CriteriaBar({ label, band }: { label: string; band: number }) {
  const percentage = (band / 9) * 100;
  const colorClass = getBandColor(band);

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-sm font-bold tabular-nums">{band.toFixed(1)}</span>
      </div>
      <div className="h-2.5 w-full rounded-full bg-muted/50 overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-700 ease-out ${colorClass}`}
          style={{ width: `${percentage}%` }}
        />
      </div>
    </div>
  );
}

function ScoreDetail({ title, score }: { title: string; score: Score }) {
  const { t } = useTranslation('common');

  return (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">{title}</CardTitle>
          <Badge variant="secondary" className="text-lg px-3 py-1">
            {score.band.toFixed(1)}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">{score.description}</p>

        {score.strengths.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-green-600">
              <CheckCircle2 className="w-4 h-4" />
              {t('grading.strengths')}
            </div>
            <ul className="space-y-1 ml-6">
              {score.strengths.map((s, i) => (
                <li key={i} className="text-sm text-muted-foreground">{s}</li>
              ))}
            </ul>
          </div>
        )}

        {score.weaknesses.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-orange-600">
              <AlertCircle className="w-4 h-4" />
              {t('grading.improvements')}
            </div>
            <ul className="space-y-1 ml-6">
              {score.weaknesses.map((w, i) => (
                <li key={i} className="text-sm text-muted-foreground">{w}</li>
              ))}
            </ul>
          </div>
        )}

        {score.suggestions.length > 0 && (
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-sm font-medium text-blue-600">
              <TrendingUp className="w-4 h-4" />
              {t('grading.suggestions')}
            </div>
            <ul className="space-y-1 ml-6">
              {score.suggestions.map((s, i) => (
                <li key={i} className="text-sm text-muted-foreground">{s}</li>
              ))}
            </ul>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function getBandLabel(band: number, t: (key: string) => string) {
  if (band >= 8) return t('grading.bandLabel.excellent');
  if (band >= 7) return t('grading.bandLabel.good');
  if (band >= 6) return t('grading.bandLabel.competent');
  if (band >= 5) return t('grading.bandLabel.modest');
  return t('grading.bandLabel.needsImprovement');
}

export function GradingResults({ result, onNewEssay, onReviseEssay, essayContent, previousResult }: GradingResultsProps) {
  const { t } = useTranslation(['common', 'submission']);

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      {/* Score Delta (revision comparison) */}
      {previousResult && (
        <ScoreDeltaCard previous={previousResult} current={result} />
      )}

      {/* Score Overview Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row items-center gap-8">
            {/* Radial overall score */}
            <div className="flex flex-col items-center gap-1">
              <RadialScoreDisplay score={result.overallBand} size={180} />
              <span className="text-base font-semibold mt-1">{t('common:grading.overall')}</span>
              <span className="text-sm text-muted-foreground">
                {getBandLabel(result.overallBand, t)}
              </span>
            </div>

            {/* Criteria bars */}
            <div className="flex-1 w-full space-y-4">
              <CriteriaBar label={t('submission:grading.criteria.taskResponse')} band={result.taskResponse.band} />
              <CriteriaBar label={t('submission:grading.criteria.coherenceCohesion')} band={result.coherenceCohesion.band} />
              <CriteriaBar label={t('submission:grading.criteria.lexicalResource')} band={result.lexicalResource.band} />
              <CriteriaBar label={t('submission:grading.criteria.grammaticalRange')} band={result.grammaticalRange.band} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Annotated Essay */}
      {essayContent && result.errors.length > 0 && (
        <Collapsible defaultOpen>
          <CollapsibleTrigger asChild>
            <Button variant="ghost" size="sm" className="w-full justify-between">
              {t('common:grading.annotatedEssay')}
              <ChevronsUpDown className="h-4 w-4" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <Card>
              <CardContent className="pt-4">
                <EssayAnnotationView content={essayContent} errors={result.errors} />
              </CardContent>
            </Card>
          </CollapsibleContent>
        </Collapsible>
      )}

      {/* Detailed Tabs */}
      <Tabs defaultValue="taskResponse" className="w-full">
        <TabsList className="grid h-auto w-full grid-cols-2 gap-1 md:grid-cols-4">
          <TabsTrigger value="taskResponse" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">{t('submission:grading.criteria.taskResponse')}</TabsTrigger>
          <TabsTrigger value="coherence" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">{t('submission:grading.criteria.coherenceCohesion')}</TabsTrigger>
          <TabsTrigger value="lexical" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">{t('submission:grading.criteria.lexicalResource')}</TabsTrigger>
          <TabsTrigger value="grammar" className="whitespace-normal px-2 py-2 text-xs sm:text-sm">{t('submission:grading.criteria.grammaticalRange')}</TabsTrigger>
        </TabsList>
        <TabsContent value="taskResponse" className="mt-4">
          <ScoreDetail title={t('submission:grading.criteria.taskResponse')} score={result.taskResponse} />
        </TabsContent>
        <TabsContent value="coherence" className="mt-4">
          <ScoreDetail title={t('submission:grading.criteria.coherenceCohesion')} score={result.coherenceCohesion} />
        </TabsContent>
        <TabsContent value="lexical" className="mt-4">
          <ScoreDetail title={t('submission:grading.criteria.lexicalResource')} score={result.lexicalResource} />
        </TabsContent>
        <TabsContent value="grammar" className="mt-4">
          <ScoreDetail title={t('submission:grading.criteria.grammaticalRange')} score={result.grammaticalRange} />
        </TabsContent>
      </Tabs>

      {/* Common Errors — only show categories with ≥1 unmatched example */}
      {(() => {
        const visibleErrors = essayContent
          ? getUnmatchedErrors(essayContent, result.errors)
          : result.errors;
        return visibleErrors.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{t('common:grading.commonErrors')}</CardTitle>
            <CardDescription>{t('common:grading.commonErrorsDesc')}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {visibleErrors.map((errorCat, idx) => (
                <div key={idx} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-medium">{errorCat.category}</h4>
                    <Badge variant="destructive">{t('common:grading.instances', { count: errorCat.count })}</Badge>
                  </div>
                  <div className="space-y-2">
                    {errorCat.examples.slice(0, 2).map((ex, i) => (
                      <div key={i} className="text-sm bg-muted p-3 rounded">
                        <div className="flex items-start gap-2">
                          <XCircle className="w-4 h-4 text-destructive mt-0.5 flex-shrink-0" />
                          <div className="flex-1">
                            <div className="font-mono text-destructive line-through">{ex.text}</div>
                            <div className="font-mono text-green-600 mt-1">→ {ex.correction}</div>
                            <div className="text-muted-foreground mt-1">{ex.explanation}</div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        ) : null;
      })()}

      <div className="flex gap-3">
        {onReviseEssay && (
          <Button onClick={onReviseEssay} variant="outline" className="flex-1">
            <Pencil className="w-4 h-4 mr-2" />
            {t('common:grading.reviseEssay')}
          </Button>
        )}
        <Button onClick={onNewEssay} variant="default" className="flex-1">
          {t('common:grading.newEssay')}
        </Button>
      </div>
    </div>
  );
}
