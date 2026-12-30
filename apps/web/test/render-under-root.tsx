import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import i18next, { type i18n } from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import enAuth from "../src/i18n/locales/en/auth.json" with { type: "json" };
import enCommon from "../src/i18n/locales/en/common.json" with { type: "json" };
import enSubmission from "../src/i18n/locales/en/submission.json" with { type: "json" };
import enShell from "../src/i18n/locales/en/shell.json" with { type: "json" };
import enQuestions from "../src/i18n/locales/en/questions.json" with { type: "json" };
import enStudio from "../src/i18n/locales/en/studio.json" with { type: "json" };
import enResults from "../src/i18n/locales/en/results.json" with { type: "json" };
import enExam from "../src/i18n/locales/en/exam.json" with { type: "json" };
import enProgress from "../src/i18n/locales/en/progress.json" with { type: "json" };
import enBilling from "../src/i18n/locales/en/billing.json" with { type: "json" };
import enLanding from "../src/i18n/locales/en/landing.json" with { type: "json" };
import enAccount from "../src/i18n/locales/en/account.json" with { type: "json" };
import enStreak from "../src/i18n/locales/en/streak.json" with { type: "json" };
import viAuth from "../src/i18n/locales/vi/auth.json" with { type: "json" };
import viCommon from "../src/i18n/locales/vi/common.json" with { type: "json" };
import viSubmission from "../src/i18n/locales/vi/submission.json" with { type: "json" };
import viShell from "../src/i18n/locales/vi/shell.json" with { type: "json" };
import viQuestions from "../src/i18n/locales/vi/questions.json" with { type: "json" };
import viStudio from "../src/i18n/locales/vi/studio.json" with { type: "json" };
import viResults from "../src/i18n/locales/vi/results.json" with { type: "json" };
import viExam from "../src/i18n/locales/vi/exam.json" with { type: "json" };
import viProgress from "../src/i18n/locales/vi/progress.json" with { type: "json" };
import viBilling from "../src/i18n/locales/vi/billing.json" with { type: "json" };
import viLanding from "../src/i18n/locales/vi/landing.json" with { type: "json" };
import viAccount from "../src/i18n/locales/vi/account.json" with { type: "json" };
import viStreak from "../src/i18n/locales/vi/streak.json" with { type: "json" };
import { Route as RootRoute } from "../src/routes/__root.tsx";

(globalThis as { React?: typeof React }).React = React;

export async function createTestI18n(lng: "vi" | "en"): Promise<i18n> {
  const instance = i18next.createInstance().use(initReactI18next);
  await instance.init({
    lng,
    defaultNS: "common",
    resources: {
      vi: {
        auth: viAuth,
        common: viCommon,
        submission: viSubmission,
        shell: viShell,
        questions: viQuestions,
        studio: viStudio,
        results: viResults,
        exam: viExam,
        progress: viProgress,
        billing: viBilling,
        landing: viLanding,
        account: viAccount,
        streak: viStreak,
      },
      en: {
        auth: enAuth,
        common: enCommon,
        submission: enSubmission,
        shell: enShell,
        questions: enQuestions,
        studio: enStudio,
        results: enResults,
        exam: enExam,
        progress: enProgress,
        billing: enBilling,
        landing: enLanding,
        account: enAccount,
        streak: enStreak,
      },
    },
    interpolation: { escapeValue: false },
  });
  return instance;
}

/** Renders `Page` inside the app's real root layout; a fresh root per call avoids the router's tree cache. */
export async function renderUnderRoot(
  Page: () => React.ReactNode,
  instance: i18n,
  queryClient = new QueryClient(),
): Promise<string> {
  const root = createRootRoute({ component: RootRoute.options.component });
  const page = createRoute({ getParentRoute: () => root, path: "/", component: Page });
  const router = createRouter({
    routeTree: root.addChildren([page]),
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
  await router.load();
  return renderToStaticMarkup(
    <I18nextProvider i18n={instance}>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router as never} />
      </QueryClientProvider>
    </I18nextProvider>,
  );
}
