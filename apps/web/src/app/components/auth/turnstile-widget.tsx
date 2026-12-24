import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";

const SITE_KEY = (import.meta.env?.VITE_TURNSTILE_SITE_KEY as string | undefined)?.trim() || null;
const SCRIPT_URL = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

interface TurnstileApi {
  render(
    container: HTMLElement,
    options: {
      sitekey: string;
      callback: (token: string) => void;
      "expired-callback": () => void;
      "error-callback": () => boolean;
    },
  ): string | null | undefined;
  remove(widgetId: string): void;
}

let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    const fail = () => {
      // Let the next widget try the download again.
      scriptPromise = null;
      script.remove();
      reject(new Error("Turnstile script failed to load"));
    };
    script.src = SCRIPT_URL;
    script.async = true;
    script.onload = () => {
      const api = (window as Window & { turnstile?: TurnstileApi }).turnstile;
      if (api) resolve(api);
      else fail();
    };
    script.onerror = fail;
    document.head.appendChild(script);
  });
  return scriptPromise;
}

function TurnstileWidget({ siteKey, onToken }: { siteKey: string; onToken: (token: string | null) => void }) {
  const { t } = useTranslation("auth");
  const containerRef = useRef<HTMLDivElement>(null);
  const [hasFailed, setHasFailed] = useState(false);

  useEffect(() => {
    let isActive = true;
    let removeWidget: (() => void) | null = null;
    const fail = () => {
      if (!isActive) return;
      onToken(null);
      setHasFailed(true);
    };

    loadTurnstile().then((turnstile) => {
      if (!isActive || !containerRef.current) return;
      const widgetId = turnstile.render(containerRef.current, {
        sitekey: siteKey,
        callback: (token) => {
          setHasFailed(false);
          onToken(token);
        },
        "expired-callback": () => onToken(null),
        "error-callback": () => {
          fail();
          return true;
        },
      });
      if (widgetId) removeWidget = () => turnstile.remove(widgetId);
      else fail();
    }).catch(fail);

    return () => {
      isActive = false;
      removeWidget?.();
    };
  }, [siteKey, onToken]);

  return (
    <div className="flex flex-col items-center gap-2">
      <div ref={containerRef} />
      {hasFailed ? (
        <p role="alert" className="text-center text-sm text-destructive">{t("captcha.loadFailed")}</p>
      ) : null}
    </div>
  );
}

/**
 * The security check for one form. Without a site key it does nothing: `widget`
 * is null and `isReady` stays true. A token works once, so call `reset` after
 * every request that used it.
 */
export function useTurnstile() {
  const [token, setToken] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  return {
    isReady: SITE_KEY === null || token !== null,
    headers: (token ? { "x-captcha-response": token } : {}) as Record<string, string>,
    reset: () => {
      setToken(null);
      setAttempt((current) => current + 1);
    },
    widget: SITE_KEY ? <TurnstileWidget key={attempt} siteKey={SITE_KEY} onToken={setToken} /> : null,
  };
}
