import type { MouseEvent, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "./ui/utils";

/** The element `SkipToContentLink` jumps to. Give it `tabIndex={-1}`. */
export const MAIN_CONTENT_ID = "main-content";

/** The one `h1` of a page, with an optional line of help and actions on the right. */
export function PageHeader({
  title,
  description,
  actions,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      data-slot="page-header"
      className={cn("flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between", className)}
    >
      <div className="min-w-0 space-y-1">
        <h1 className="text-2xl leading-8 font-bold text-foreground">{title}</h1>
        {description ? (
          <p className="text-sm leading-5.5 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </header>
  );
}

/** First stop for keyboard users: jumps over the navigation. Hidden until focused. */
export function SkipToContentLink() {
  const { t } = useTranslation("shell");

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    // Moves focus without adding a hash to the URL, which the router would treat as a navigation.
    event.preventDefault();
    document.getElementById(MAIN_CONTENT_ID)?.focus();
  }

  return (
    <a
      href={`#${MAIN_CONTENT_ID}`}
      onClick={handleClick}
      className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-sm focus:bg-card focus:px-4 focus:py-2.5 focus:text-sm focus:font-semibold focus:text-foreground focus:shadow-md focus:outline-2 focus:outline-offset-2 focus:outline-ring"
    >
      {t("skipToContent")}
    </a>
  );
}
