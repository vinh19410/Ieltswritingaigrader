import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { CheckCircle2, AlertCircle, XCircle, TrendingUp } from "lucide-react";
import { Button } from "./ui/button";
import { RadialScoreDisplay } from "./radial-score-display";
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
}

function getBandColor(band: number) {
  if (band >= 8) return "bg-green-500";
  if (band >= 7) return "bg-blue-500";
  if (band >= 6) return "bg-yellow-500";
  if (band >= 5) return "bg-orange-500";
  return "bg-red-500";
}

function getBandLabel(band: number) {
  if (band >= 8) return "Excellent";
  if (band >= 7) return "Good";
  if (band >= 6) return "Competent";
  if (band >= 5) return "Modest";
  return "Needs Improvement";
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
              Strengths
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
              Areas for Improvement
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
              Suggestions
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

export function GradingResults({ result, onNewEssay }: GradingResultsProps) {
  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      {/* Score Overview Card */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col md:flex-row items-center gap-8">
            {/* Radial overall score */}
            <div className="flex flex-col items-center gap-1">
              <RadialScoreDisplay score={result.overallBand} size={180} />
              <span className="text-base font-semibold mt-1">Overall Band</span>
              <span className="text-sm text-muted-foreground">
                {getBandLabel(result.overallBand)}
              </span>
            </div>

            {/* Criteria bars */}
            <div className="flex-1 w-full space-y-4">
              <CriteriaBar label="Task Response" band={result.taskResponse.band} />
              <CriteriaBar label="Coherence & Cohesion" band={result.coherenceCohesion.band} />
              <CriteriaBar label="Lexical Resource" band={result.lexicalResource.band} />
              <CriteriaBar label="Grammatical Range & Accuracy" band={result.grammaticalRange.band} />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Detailed Tabs */}
      <Tabs defaultValue="taskResponse" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="taskResponse">Task Response</TabsTrigger>
          <TabsTrigger value="coherence">Coherence</TabsTrigger>
          <TabsTrigger value="lexical">Lexical</TabsTrigger>
          <TabsTrigger value="grammar">Grammar</TabsTrigger>
        </TabsList>
        <TabsContent value="taskResponse" className="mt-4">
          <ScoreDetail title="Task Response" score={result.taskResponse} />
        </TabsContent>
        <TabsContent value="coherence" className="mt-4">
          <ScoreDetail title="Coherence & Cohesion" score={result.coherenceCohesion} />
        </TabsContent>
        <TabsContent value="lexical" className="mt-4">
          <ScoreDetail title="Lexical Resource" score={result.lexicalResource} />
        </TabsContent>
        <TabsContent value="grammar" className="mt-4">
          <ScoreDetail title="Grammatical Range & Accuracy" score={result.grammaticalRange} />
        </TabsContent>
      </Tabs>

      {/* Common Errors */}
      {result.errors.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Common Errors Detected</CardTitle>
            <CardDescription>
              Track your recurring mistakes and get targeted practice
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {result.errors.map((errorCat, idx) => (
                <div key={idx} className="border rounded-lg p-4">
                  <div className="flex items-center justify-between mb-2">
                    <h4 className="font-medium">{errorCat.category}</h4>
                    <Badge variant="destructive">{errorCat.count} instances</Badge>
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
      )}

      <div className="flex gap-3">
        <Button onClick={onNewEssay} variant="default" className="flex-1">
          Submit Another Essay
        </Button>
      </div>
    </div>
  );
}
