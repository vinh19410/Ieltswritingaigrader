import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { Alert, AlertDescription } from "./ui/alert";
import { CheckCircle2, AlertCircle, XCircle, TrendingUp, BookOpen } from "lucide-react";
import { Button } from "./ui/button";

interface Score {
  band: number;
  description: string;
  strengths: string[];
  weaknesses: string[];
  suggestions: string[];
}

interface GradingResult {
  overallBand: number;
  taskResponse: Score;
  coherenceCohesion: Score;
  lexicalResource: Score;
  grammaticalRange: Score;
  essay: {
    task: string;
    type: string;
    content: string;
    question: string;
  };
  errors: {
    category: string;
    count: number;
    examples: { text: string; correction: string; explanation: string }[];
  }[];
}

interface GradingResultsProps {
  result: GradingResult;
  onNewEssay: () => void;
  onViewDrills: () => void;
}

export function GradingResults({ result, onNewEssay, onViewDrills }: GradingResultsProps) {
  const getBandColor = (band: number) => {
    if (band >= 8) return "bg-green-500";
    if (band >= 7) return "bg-blue-500";
    if (band >= 6) return "bg-yellow-500";
    if (band >= 5) return "bg-orange-500";
    return "bg-red-500";
  };

  const getBandLabel = (band: number) => {
    if (band >= 8) return "Excellent";
    if (band >= 7) return "Good";
    if (band >= 6) return "Competent";
    if (band >= 5) return "Modest";
    return "Needs Improvement";
  };

  const renderScore = (title: string, score: Score) => (
    <Card>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">{title}</CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="secondary" className="text-lg px-3 py-1">
              {score.band.toFixed(1)}
            </Badge>
            <span className="text-sm text-muted-foreground">{getBandLabel(score.band)}</span>
          </div>
        </div>
        <Progress value={(score.band / 9) * 100} className="h-2" />
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <p className="text-sm text-muted-foreground mb-2">{score.description}</p>
        </div>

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

  return (
    <div className="w-full max-w-6xl mx-auto space-y-6">
      <Card className={`border-2 ${getBandColor(result.overallBand)}`}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle>Overall Band Score</CardTitle>
              <CardDescription>
                Based on all four assessment criteria
              </CardDescription>
            </div>
            <div className="text-right">
              <div className="text-5xl font-bold">{result.overallBand.toFixed(1)}</div>
              <div className="text-sm text-muted-foreground">{getBandLabel(result.overallBand)}</div>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className={`rounded-lg p-4 ${getBandColor(result.taskResponse.band)} bg-opacity-10`}>
          <div className="text-sm font-medium mb-1">Task Response</div>
          <div className="text-2xl font-bold">{result.taskResponse.band.toFixed(1)}</div>
        </div>
        <div className={`rounded-lg p-4 ${getBandColor(result.coherenceCohesion.band)} bg-opacity-10`}>
          <div className="text-sm font-medium mb-1">Coherence & Cohesion</div>
          <div className="text-2xl font-bold">{result.coherenceCohesion.band.toFixed(1)}</div>
        </div>
        <div className={`rounded-lg p-4 ${getBandColor(result.lexicalResource.band)} bg-opacity-10`}>
          <div className="text-sm font-medium mb-1">Lexical Resource</div>
          <div className="text-2xl font-bold">{result.lexicalResource.band.toFixed(1)}</div>
        </div>
        <div className={`rounded-lg p-4 ${getBandColor(result.grammaticalRange.band)} bg-opacity-10`}>
          <div className="text-sm font-medium mb-1">Grammatical Range & Accuracy</div>
          <div className="text-2xl font-bold">{result.grammaticalRange.band.toFixed(1)}</div>
        </div>
      </div>

      <Tabs defaultValue="taskResponse" className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="taskResponse">Task Response</TabsTrigger>
          <TabsTrigger value="coherence">Coherence</TabsTrigger>
          <TabsTrigger value="lexical">Lexical</TabsTrigger>
          <TabsTrigger value="grammar">Grammar</TabsTrigger>
        </TabsList>
        <TabsContent value="taskResponse" className="mt-4">
          {renderScore("Task Response", result.taskResponse)}
        </TabsContent>
        <TabsContent value="coherence" className="mt-4">
          {renderScore("Coherence & Cohesion", result.coherenceCohesion)}
        </TabsContent>
        <TabsContent value="lexical" className="mt-4">
          {renderScore("Lexical Resource", result.lexicalResource)}
        </TabsContent>
        <TabsContent value="grammar" className="mt-4">
          {renderScore("Grammatical Range & Accuracy", result.grammaticalRange)}
        </TabsContent>
      </Tabs>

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
            <Button onClick={onViewDrills} variant="outline" className="w-full mt-4">
              <BookOpen className="w-4 h-4 mr-2" />
              Practice These Errors with Targeted Drills
            </Button>
          </CardContent>
        </Card>
      )}

      <div className="flex gap-3">
        <Button onClick={onNewEssay} variant="default" className="flex-1">
          Submit Another Essay
        </Button>
        <Button onClick={onViewDrills} variant="outline" className="flex-1">
          View Practice Drills
        </Button>
      </div>
    </div>
  );
}
