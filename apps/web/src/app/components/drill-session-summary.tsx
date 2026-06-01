import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { Trophy, Target, Flame } from "lucide-react";

interface DrillSessionSummaryProps {
  score: number;
  total: number;
  xpEarned: number;
  onContinue: () => void;
  onBack: () => void;
}

export function DrillSessionSummary({ score, total, xpEarned, onContinue, onBack }: DrillSessionSummaryProps) {
  const percentage = total > 0 ? Math.round((score / total) * 100) : 0;

  return (
    <Card className="bg-gradient-to-r from-blue-50 to-purple-50 dark:from-blue-950 dark:to-purple-950 border-blue-200 dark:border-blue-800">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trophy className="w-6 h-6 text-yellow-500" />
          Session Complete!
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-3 gap-4 text-center">
          <div>
            <div className="text-2xl font-bold">{score}/{total}</div>
            <div className="text-sm text-muted-foreground">Correct</div>
          </div>
          <div>
            <div className="text-2xl font-bold">{percentage}%</div>
            <div className="text-sm text-muted-foreground">Accuracy</div>
          </div>
          <div>
            <div className="text-2xl font-bold flex items-center justify-center gap-1">
              <Flame className="w-5 h-5 text-orange-500" />
              {xpEarned}
            </div>
            <div className="text-sm text-muted-foreground">XP Earned</div>
          </div>
        </div>

        {percentage >= 80 && (
          <Badge variant="secondary" className="w-full justify-center py-2">
            <Target className="w-4 h-4 mr-2" />
            Great performance!
          </Badge>
        )}

        <div className="flex gap-3">
          <Button onClick={onBack} variant="outline" className="flex-1">
            Back to Questions
          </Button>
          <Button onClick={onContinue} className="flex-1">
            Continue Practice
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
