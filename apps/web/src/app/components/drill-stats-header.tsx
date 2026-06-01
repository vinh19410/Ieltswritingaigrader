import { Flame, Trophy } from "lucide-react";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import { useDrillStats } from "../hooks/use-drill-queries";

export function DrillStatsHeader() {
  const { data, isLoading } = useDrillStats();
  const stats = data?.stats;

  if (isLoading || !stats) return null;

  const nextLevelXp = Math.pow(stats.level + 1, 2) * 100;
  const prevLevelXp = Math.pow(stats.level, 2) * 100;
  const progressToNext = nextLevelXp > prevLevelXp
    ? ((stats.xp - prevLevelXp) / (nextLevelXp - prevLevelXp)) * 100
    : 0;

  return (
    <div className="flex items-center gap-4 p-3 rounded-lg border bg-card">
      <div className="flex items-center gap-2">
        <Trophy className="w-4 h-4 text-yellow-500" />
        <span className="text-sm font-medium">Lv.{stats.level}</span>
      </div>

      <div className="flex-1 space-y-1">
        <div className="flex justify-between text-xs text-muted-foreground">
          <span>{stats.xp} XP</span>
          <span>{nextLevelXp} XP</span>
        </div>
        <Progress value={progressToNext} className="h-2" />
      </div>

      <div className="flex items-center gap-1">
        <Flame className={`w-4 h-4 ${
          stats.currentStreak >= 30 ? "text-purple-500" :
          stats.currentStreak >= 7 ? "text-red-500" :
          "text-orange-500"
        }`} />
        <span className="text-sm font-medium">{stats.currentStreak}</span>
      </div>

      {stats.badges.length > 0 && (
        <Badge variant="secondary" className="text-xs">
          {stats.badges.length} badges
        </Badge>
      )}
    </div>
  );
}
