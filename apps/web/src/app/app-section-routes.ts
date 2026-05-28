export type AppSection = "questions" | "submit" | "results" | "tracking" | "drills" | "plans";

export const APP_SECTION_ROUTES = {
  questions: "/questions",
  submit: "/questions",
  results: "/results",
  tracking: "/tracking",
  drills: "/drills",
  plans: "/plans",
} as const satisfies Record<AppSection, string>;

export type AppSectionRoute = (typeof APP_SECTION_ROUTES)[AppSection];

export function getAppSectionFromPathname(pathname: string): AppSection {
  const normalizedPath = pathname.replace(/\/+$/, "") || "/";

  for (const [section, route] of Object.entries(APP_SECTION_ROUTES)) {
    if (normalizedPath === route || normalizedPath.startsWith(`${route}/`)) {
      return section as AppSection;
    }
  }

  return "questions";
}
