export type AppSection = "questions" | "full-test" | "submit" | "results" | "tracking" | "submissions" | "leaderboard" | "profile";

export const APP_SECTION_ROUTES = {
  questions: "/questions",
  "full-test": "/questions",
  submit: "/questions",
  results: "/results",
  tracking: "/tracking",
  submissions: "/submissions",
  leaderboard: "/leaderboard",
  profile: "/profile",
} as const satisfies Record<AppSection, string>;

export type AppSectionRoute = (typeof APP_SECTION_ROUTES)[AppSection];

export function getAppSectionFromPathname(pathname: string): AppSection {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";

  if (normalizedPath === "/submissions" || normalizedPath.startsWith("/submissions/")) {
    return "submissions";
  }

  for (const [section, route] of Object.entries(APP_SECTION_ROUTES)) {
    if (normalizedPath === route || normalizedPath.startsWith(`${route}/`)) {
      return section as AppSection;
    }
  }

  return "questions";
}
