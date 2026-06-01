import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Trophy, Flame, Zap, Star, Award, Medal, TrendingUp, Crown, CheckCircle } from "lucide-react";
import { useDrillStats } from "../hooks/use-drill-queries";

const ICON_MAP: Record<string, React.ReactNode> = {
  trophy: <Trophy className="w-5 h-5" />,
  flame: <Flame className="w-5 h-5" />,
  zap: <Zap className="w-5 h-5" />,
  star: <Star className="w-5 h-5" />,
  award: <Award className="w-5 h-5" />,
  medal: <Medal className="w-5 h-5" />,
  "trending-up": <TrendingUp className="w-5 h-5" />,
  crown: <Crown className="w-5 h-5" />,
  "check-circle": <CheckCircle className="w-5 h-5" />,
};

export function DrillBadgeShowcase() {
  const { data } = useDrillStats();
  const badges = data?.stats?.badges ?? [];

  if (badges.length === 0) return null;

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-sm">Badges Earned</CardTitle>
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-2">
          {badges.map((badge) => (
            <Badge
              key={badge.id}
              variant="secondary"
              className="flex items-center gap-1.5 py-1.5 px-3"
              title={badge.description}
            >
              {ICON_MAP[badge.icon] ?? <Award className="w-4 h-4" />}
              {badge.name}
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
