import type { ReactNode } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card, CardContent } from "../ui/card";
import { WriteBuddyIcon } from "../writebuddy-logo";

/** The one card on an account page: logo, page title, then the form. */
export function AuthCard({
  title,
  description,
  visual = <WriteBuddyIcon size={48} />,
  children,
}: {
  title: ReactNode;
  description?: ReactNode;
  visual?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="w-full max-w-105 gap-6 py-2 shadow-sm">
      <header className="flex flex-col items-center gap-4 px-5 pt-5 text-center">
        {visual}
        <div className="space-y-1.5">
          <h1 className="text-2xl leading-8 font-bold text-foreground">{title}</h1>
          {description ? (
            <p className="text-sm leading-5.5 break-words text-muted-foreground">{description}</p>
          ) : null}
        </div>
      </header>
      <CardContent className="space-y-4">{children}</CardContent>
    </Card>
  );
}

/** Rule with a word in the middle, between Google and the email form. */
export function AuthDivider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-xs text-muted-foreground">
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
      {label}
      <span aria-hidden="true" className="h-px flex-1 bg-border" />
    </div>
  );
}

/** Eye button at the end of a password field. Give the input `pr-12`. */
export function PasswordVisibilityButton({
  isVisible,
  onToggle,
}: {
  isVisible: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation("auth");

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={t(isVisible ? "passwordVisibility.hide" : "passwordVisibility.show")}
      className="absolute top-0 right-0 flex size-11 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring"
    >
      {isVisible ? (
        <EyeOff className="size-4" aria-hidden="true" />
      ) : (
        <Eye className="size-4" aria-hidden="true" />
      )}
    </button>
  );
}

export function GoogleIcon() {
  return (
    <svg className="size-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="currentColor"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="currentColor"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="currentColor"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}
