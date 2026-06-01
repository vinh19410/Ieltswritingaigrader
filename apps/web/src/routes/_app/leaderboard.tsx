import { createFileRoute } from "@tanstack/react-router";
import { DrillLeaderboard } from "../../app/components/drill-leaderboard";
import { DrillBadgeShowcase } from "../../app/components/drill-badge-showcase";

export const Route = createFileRoute("/_app/leaderboard")({
  component: LeaderboardRoute,
});

function LeaderboardRoute() {
  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      <h2 className="text-2xl font-bold">Leaderboard</h2>
      <DrillLeaderboard />
      <DrillBadgeShowcase />
    </div>
  );
}
