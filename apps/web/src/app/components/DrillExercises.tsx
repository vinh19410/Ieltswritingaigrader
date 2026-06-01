import { useState, useRef } from "react";
import { useSearch } from "@tanstack/react-router";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import { CheckCircle2, XCircle, Loader2, BookOpen } from "lucide-react";
import { Alert, AlertDescription } from "./ui/alert";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import { useDrills, useReviewQueue, useSubmitDrillAnswer } from "../hooks/use-drill-queries";
import { DrillExerciseMcq } from "./drill-exercise-mcq";
import { DrillExerciseFillBlank } from "./drill-exercise-fill-blank";
import { DrillExerciseErrorCorrection } from "./drill-exercise-error-correction";
import { DrillSessionSummary } from "./drill-session-summary";
import { DrillStatsHeader } from "./drill-stats-header";
import type { DrillQuestionDoc, DrillAnswerResult } from "../api-client";

export function DrillExercises() {
  const search = useSearch({ from: "/_app/drills" });
  const category = (search as { category?: string }).category;

  const [mode, setMode] = useState<"new" | "review">("new");
  const [currentIndex, setCurrentIndex] = useState(0);
  const [score, setScore] = useState(0);
  const [totalXp, setTotalXp] = useState(0);
  const [feedback, setFeedback] = useState<DrillAnswerResult | null>(null);
  const [sessionDone, setSessionDone] = useState(false);
  const startTimeRef = useRef<number>(Date.now());

  const drillsQuery = useDrills({ category, limit: 10 });
  const reviewQuery = useReviewQueue(10);
  const submitAnswer = useSubmitDrillAnswer();

  const questions: DrillQuestionDoc[] =
    mode === "review"
      ? reviewQuery.data?.questions ?? []
      : drillsQuery.data?.questions ?? [];

  const isLoading = mode === "review" ? reviewQuery.isLoading : drillsQuery.isLoading;
  const currentQuestion = questions[currentIndex];
  const progress = questions.length > 0 ? ((currentIndex + 1) / questions.length) * 100 : 0;

  const handleSubmit = (answer: string) => {
    if (!currentQuestion) return;
    const timeTakenMs = Date.now() - startTimeRef.current;

    submitAnswer.mutate(
      { questionId: currentQuestion._id, answer, timeTakenMs },
      {
        onSuccess: (result) => {
          setFeedback(result);
          if (result.isCorrect) setScore((s) => s + 1);
          setTotalXp((x) => x + result.xpEarned);
        },
      },
    );
  };

  const handleNext = () => {
    setFeedback(null);
    startTimeRef.current = Date.now();
    if (currentIndex < questions.length - 1) {
      setCurrentIndex((i) => i + 1);
    } else {
      setSessionDone(true);
    }
  };

  const resetSession = () => {
    setCurrentIndex(0);
    setScore(0);
    setTotalXp(0);
    setFeedback(null);
    setSessionDone(false);
    startTimeRef.current = Date.now();
    if (mode === "review") {
      reviewQuery.refetch();
    } else {
      drillsQuery.refetch();
    }
  };

  if (sessionDone) {
    return (
      <div className="w-full max-w-4xl mx-auto">
        <DrillSessionSummary
          score={score}
          total={questions.length}
          xpEarned={totalXp}
          onContinue={resetSession}
          onBack={() => setSessionDone(false)}
        />
      </div>
    );
  }

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <DrillStatsHeader />

      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Practice Drills</h2>
          <p className="text-muted-foreground">
            {category ? `Category: ${category}` : "Master your weak areas with focused exercises"}
          </p>
        </div>
        <Badge variant="secondary" className="text-lg px-4 py-2">
          {score} / {questions.length}
        </Badge>
      </div>

      <Tabs value={mode} onValueChange={(v) => { setMode(v as "new" | "review"); setCurrentIndex(0); setFeedback(null); }}>
        <TabsList>
          <TabsTrigger value="new">
            <BookOpen className="w-4 h-4 mr-2" />
            New Drills
          </TabsTrigger>
          <TabsTrigger value="review">
            Review Queue
            {(reviewQuery.data?.questions?.length ?? 0) > 0 && (
              <Badge variant="destructive" className="ml-2 text-xs">
                {reviewQuery.data?.questions.length}
              </Badge>
            )}
          </TabsTrigger>
        </TabsList>

        <TabsContent value={mode} className="mt-4">
          {isLoading && (
            <Card>
              <CardContent className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin mr-2" />
                Loading drills...
              </CardContent>
            </Card>
          )}

          {!isLoading && questions.length === 0 && (
            <Card>
              <CardContent className="text-center py-12">
                <BookOpen className="w-12 h-12 mx-auto text-muted-foreground mb-4" />
                <p className="text-lg font-medium">
                  {mode === "review" ? "All caught up!" : "No drills available"}
                </p>
                <p className="text-muted-foreground mt-1">
                  {mode === "review"
                    ? "No items due for review. Practice new drills to build your queue."
                    : "Submit an essay for grading to generate practice drills."}
                </p>
              </CardContent>
            </Card>
          )}

          {!isLoading && currentQuestion && (
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between">
                  <div>
                    <Badge className="mb-2">{currentQuestion.category}</Badge>
                    <CardTitle>
                      Exercise {currentIndex + 1} of {questions.length}
                    </CardTitle>
                  </div>
                  <Badge variant="outline">
                    {currentQuestion.type === "mcq" ? "Multiple Choice" :
                     currentQuestion.type === "fill_blank" ? "Fill in the Blank" :
                     "Error Correction"}
                  </Badge>
                </div>
                <Progress value={progress} className="mt-2" />
              </CardHeader>
              <CardContent className="space-y-6">
                {!feedback && currentQuestion.type === "mcq" && (
                  <DrillExerciseMcq
                    question={currentQuestion}
                    onSubmit={handleSubmit}
                    disabled={submitAnswer.isPending}
                  />
                )}
                {!feedback && currentQuestion.type === "fill_blank" && (
                  <DrillExerciseFillBlank
                    question={currentQuestion}
                    onSubmit={handleSubmit}
                    disabled={submitAnswer.isPending}
                  />
                )}
                {!feedback && currentQuestion.type === "error_correction" && (
                  <DrillExerciseErrorCorrection
                    question={currentQuestion}
                    onSubmit={handleSubmit}
                    disabled={submitAnswer.isPending}
                  />
                )}

                {submitAnswer.isPending && (
                  <div className="flex items-center justify-center py-4">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                    Checking...
                  </div>
                )}

                {feedback && (
                  <>
                    <Alert className={feedback.isCorrect
                      ? "border-green-500 bg-green-50 dark:bg-green-950"
                      : "border-orange-500 bg-orange-50 dark:bg-orange-950"
                    }>
                      <AlertDescription className="space-y-2">
                        <div className="flex items-center gap-2 font-medium">
                          {feedback.isCorrect ? (
                            <>
                              <CheckCircle2 className="w-5 h-5 text-green-600" />
                              <span>Correct! +{feedback.xpEarned} XP</span>
                            </>
                          ) : (
                            <>
                              <XCircle className="w-5 h-5 text-orange-600" />
                              <span>Not quite right (+{feedback.xpEarned} XP)</span>
                            </>
                          )}
                        </div>
                        {!feedback.isCorrect && (
                          <p className="text-sm"><strong>Correct answer:</strong> {feedback.correctAnswer}</p>
                        )}
                        <p className="text-sm text-muted-foreground">{feedback.explanation}</p>
                      </AlertDescription>
                    </Alert>

                    <Button onClick={handleNext} className="w-full">
                      {currentIndex < questions.length - 1 ? "Next Exercise" : "Finish Session"}
                    </Button>
                  </>
                )}
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
