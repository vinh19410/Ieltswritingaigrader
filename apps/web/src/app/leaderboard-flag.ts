/**
 * Whether learners see the leaderboard. Off until there are enough of them for a ranking worth
 * showing. This is a build-time option, so changing it takes a new deploy.
 */
export function isLeaderboardEnabled(): boolean {
  return import.meta.env?.VITE_LEADERBOARD_ENABLED === "true";
}
