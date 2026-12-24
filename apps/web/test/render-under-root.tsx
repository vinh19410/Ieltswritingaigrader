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
import viAuth from "../src/i18n/locales/vi/auth.json" with { type: "json" };
import viCommon from "../src/i18n/locales/vi/common.json" with { type: "json" };
import viSubmission from "../src/i18n/locales/vi/submission.json" with { type: "json" };
import { Route as RootRoute } from "../src/routes/__root.tsx";

(globalThis as { React?: typeof React }).React = React;

export async function createTestI18n(lng: "vi" | "en"): Promise<i18n> {
  const instance = i18next.createInstance().use(initReactI18next);
  await instance.init({
    lng,
    defaultNS: "common",
    resources: {
      vi: { auth: viAuth, common: viCommon, submission: viSubmission },
      en: { auth: enAuth, common: enCommon, submission: enSubmission },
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
