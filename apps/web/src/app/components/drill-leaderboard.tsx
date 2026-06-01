import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Flame, Trophy } from "lucide-react";
import { useLeaderboard } from "../hooks/use-drill-queries";

export function DrillLeaderboard() {
  const { data, isLoading } = useLeaderboard(20, 0);
  const entries = data?.entries ?? [];

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          Loading leaderboard...
        </CardContent>
      </Card>
    );
  }

  if (entries.length === 0) {
    return (
      <Card>
        <CardContent className="py-8 text-center text-muted-foreground">
          <Trophy className="w-10 h-10 mx-auto mb-3 opacity-50" />
          <p className="font-medium">Be the first to practice!</p>
          <p className="text-sm mt-1">Complete drills to appear on the leaderboard.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Trophy className="w-5 h-5 text-yellow-500" />
          Leaderboard
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="space-y-2">
          {entries.map((entry, idx) => (
            <div
              key={entry.userId}
              className="flex items-center gap-3 p-3 rounded-lg border"
            >
              <span className="text-lg font-bold w-8 text-center text-muted-foreground">
                {idx + 1}
              </span>
              <div className="flex-1">
                <div className="font-medium text-sm">User {entry.userId.slice(-6)}</div>
                <div className="text-xs text-muted-foreground">Level {entry.level}</div>
              </div>
              <div className="flex items-center gap-3">
                <div className="flex items-center gap-1 text-sm">
                  <Flame className="w-4 h-4 text-orange-500" />
                  {entry.currentStreak}
                </div>
                <Badge variant="secondary">{entry.xp} XP</Badge>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
