
import './i18n'
import * as Sentry from "@sentry/react";
import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { createRoot } from "react-dom/client";
import { setTokenGetter } from "./app/api-client";
import { AuthProvider } from "./app/auth/auth-context";
import { authTokenStore } from "./app/auth/auth-token-store";
import { startFacebookPixel } from "./app/facebook-pixel";
import { queryClient } from "./app/query-client";
import { scrubSharedTokenFromSentryEvent } from "./app/shared-analytics-hygiene";
import { router } from "./router";
import "./styles/index.css";

setTokenGetter(() => Promise.resolve(authTokenStore.get()));

const sentryDsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
if (sentryDsn) {
  Sentry.init({
    dsn: sentryDsn,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0.1,
    beforeSend(event) {
      return scrubSharedTokenFromSentryEvent(event);
    },
  });
}

const fbPixelId = import.meta.env.VITE_FB_PIXEL_ID as string | undefined;
if (fbPixelId) {
  startFacebookPixel(fbPixelId);
}

createRoot(document.getElementById("root")!).render(
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  </QueryClientProvider>,
);
