import { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import { RadioGroup, RadioGroupItem } from "./ui/radio-group";
import { Label } from "./ui/label";
import { CheckCircle2, XCircle, BookOpen, Trophy, Target } from "lucide-react";
import { Alert, AlertDescription } from "./ui/alert";

interface Exercise {
  id: string;
  category: string;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

const EXERCISES: Exercise[] = [
  {
    id: "1",
    category: "Subject-Verb Agreement",
    question: "The number of students who ____ studying abroad ____ increasing.",
    options: ["is / is", "are / are", "is / are", "are / is"],
    correct: 3,
    explanation: "The subject 'number' is singular, so we use 'are' for the relative clause and 'is' for the main verb."
  },
  {
    id: "2",
    category: "Article Usage",
    question: "Technology has made ____ significant impact on ____ education system.",
    options: ["a / the", "the / a", "a / an", "the / the"],
    correct: 0,
    explanation: "'A significant impact' is the first mention, while 'the education system' refers to a specific, known system."
  },
  {
    id: "3",
    category: "Cohesive Devices",
    question: "Choose the MOST appropriate cohesive device: 'Many students prefer online learning. ____, some still value face-to-face interaction.'",
    options: ["Moreover", "However", "Furthermore", "In addition"],
    correct: 1,
    explanation: "'However' shows contrast between the two ideas, which is the logical relationship here."
  },
  {
    id: "4",
    category: "Word Choice/Collocation",
    question: "The government should ____ measures to reduce pollution.",
    options: ["make", "do", "take", "give"],
    correct: 2,
    explanation: "The correct collocation is 'take measures'. We don't 'make measures' or 'do measures'."
  },
  {
    id: "5",
    category: "Tense Consistency",
    question: "If the company ____ in renewable energy, it ____ significant profits in the future.",
    options: ["invested / makes", "invests / will make", "will invest / makes", "has invested / made"],
    correct: 1,
    explanation: "This is a first conditional sentence: if + present simple, will + infinitive."
  },
];

export function DrillExercises() {
  const [currentExercise, setCurrentExercise] = useState(0);
  const [selectedAnswer, setSelectedAnswer] = useState<number | null>(null);
  const [showResult, setShowResult] = useState(false);
  const [score, setScore] = useState(0);
  const [completed, setCompleted] = useState<Set<string>>(new Set());

  const exercise = EXERCISES[currentExercise];
  const progress = ((currentExercise + 1) / EXERCISES.length) * 100;
  const isCorrect = selectedAnswer === exercise.correct;

  const handleSubmit = () => {
    if (selectedAnswer === null) return;
    setShowResult(true);
    if (isCorrect && !completed.has(exercise.id)) {
      setScore(score + 1);
      setCompleted(new Set([...completed, exercise.id]));
    }
  };

  const handleNext = () => {
    setSelectedAnswer(null);
    setShowResult(false);
    if (currentExercise < EXERCISES.length - 1) {
      setCurrentExercise(currentExercise + 1);
    }
  };

  const handlePrevious = () => {
    setSelectedAnswer(null);
    setShowResult(false);
    if (currentExercise > 0) {
      setCurrentExercise(currentExercise - 1);
    }
  };

  const resetDrill = () => {
    setCurrentExercise(0);
    setSelectedAnswer(null);
    setShowResult(false);
    setScore(0);
    setCompleted(new Set());
  };

  const isCompleted = currentExercise === EXERCISES.length - 1 && showResult;

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Targeted Practice Drills</h2>
          <p className="text-muted-foreground">Master your weak areas with focused exercises</p>
        </div>
        <div className="flex items-center gap-3">
          <Badge variant="secondary" className="text-lg px-4 py-2">
            <Trophy className="w-4 h-4 mr-2" />
            {score} / {EXERCISES.length}
          </Badge>
        </div>
      </div>

      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <Badge className="mb-2">{exercise.category}</Badge>
              <CardTitle>Exercise {currentExercise + 1} of {EXERCISES.length}</CardTitle>
            </div>
            <div className="text-right">
              <div className="text-sm text-muted-foreground mb-1">Progress</div>
              <div className="text-2xl font-bold">{Math.round(progress)}%</div>
            </div>
          </div>
          <Progress value={progress} className="mt-2" />
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="space-y-4">
            <div className="p-4 bg-muted rounded-lg">
              <p className="text-lg">{exercise.question}</p>
            </div>

            <RadioGroup
              value={selectedAnswer?.toString()}
              onValueChange={(v) => setSelectedAnswer(parseInt(v))}
              disabled={showResult}
            >
              <div className="space-y-3">
                {exercise.options.map((option, idx) => (
                  <div
                    key={idx}
                    className={`flex items-center space-x-3 p-4 border rounded-lg transition-colors ${
                      showResult && idx === exercise.correct
                        ? "border-green-500 bg-green-50 dark:bg-green-950"
                        : showResult && idx === selectedAnswer && idx !== exercise.correct
                        ? "border-red-500 bg-red-50 dark:bg-red-950"
                        : "hover:bg-muted"
                    }`}
                  >
                    <RadioGroupItem value={idx.toString()} id={`option-${idx}`} />
                    <Label htmlFor={`option-${idx}`} className="flex-1 cursor-pointer">
                      {option}
                    </Label>
                    {showResult && idx === exercise.correct && (
                      <CheckCircle2 className="w-5 h-5 text-green-600" />
                    )}
                    {showResult && idx === selectedAnswer && idx !== exercise.correct && (
                      <XCircle className="w-5 h-5 text-red-600" />
                    )}
                  </div>
                ))}
              </div>
            </RadioGroup>
          </div>

          {showResult && (
            <Alert className={isCorrect ? "border-green-500 bg-green-50 dark:bg-green-950" : "border-orange-500 bg-orange-50 dark:bg-orange-950"}>
              <AlertDescription className="space-y-2">
                <div className="flex items-center gap-2 font-medium">
                  {isCorrect ? (
                    <>
                      <CheckCircle2 className="w-5 h-5 text-green-600" />
                      <span className="text-green-900 dark:text-green-100">Correct!</span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 text-orange-600" />
                      <span className="text-orange-900 dark:text-orange-100">Not quite right</span>
                    </>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">{exercise.explanation}</p>
              </AlertDescription>
            </Alert>
          )}

          <div className="flex gap-3">
            <Button
              onClick={handlePrevious}
              variant="outline"
              disabled={currentExercise === 0}
              className="flex-1"
            >
              Previous
            </Button>
            {!showResult ? (
              <Button
                onClick={handleSubmit}
                disabled={selectedAnswer === null}
                className="flex-1"
              >
                Check Answer
              </Button>
            ) : (
              <Button
                onClick={handleNext}
                disabled={currentExercise === EXERCISES.length - 1}
                className="flex-1"
              >
                Next Exercise
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {isCompleted && (
        <Card className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950 border-blue-200 dark:border-blue-800">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy className="w-6 h-6 text-yellow-500" />
              Drill Complete!
            </CardTitle>
            <CardDescription>
              You scored {score} out of {EXERCISES.length} ({Math.round((score / EXERCISES.length) * 100)}%)
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button onClick={resetDrill} variant="default" className="w-full">
              <Target className="w-4 h-4 mr-2" />
              Start Over
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Available Drill Categories</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Badge variant="outline">Subject-Verb Agreement</Badge>
            <Badge variant="outline">Article Usage</Badge>
            <Badge variant="outline">Cohesive Devices</Badge>
            <Badge variant="outline">Word Choice/Collocation</Badge>
            <Badge variant="outline">Tense Consistency</Badge>
            <Badge variant="outline">Passive Voice</Badge>
            <Badge variant="outline">Conditionals</Badge>
            <Badge variant="outline">Relative Clauses</Badge>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
