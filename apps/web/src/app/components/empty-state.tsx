import type { ReactNode } from "react";
import { MeoCam, type MeoCamPose } from "./meo-cam";
import { cn } from "./ui/utils";

/** The centred picture, title, sentence and button shared by every empty, error and blocked screen. */
export function StatePanel({
  visual,
  title,
  description,
  action,
  headingLevel = 2,
  role,
  className,
}: {
  visual?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  /** 1 only when this is the whole page. */
  headingLevel?: 1 | 2 | 3;
  role?: "alert" | "status";
  className?: string;
}) {
  const Heading = `h${headingLevel}` as const;

  return (
    <div
      data-slot="state-panel"
      role={role}
      className={cn(
        "mx-auto flex w-full max-w-md flex-col items-center gap-4 px-4 py-10 text-center",
        className,
      )}
    >
      {visual}
      <div className="space-y-1.5">
        <Heading className="text-base leading-6 font-semibold text-foreground">{title}</Heading>
        {description ? (
          <p className="text-sm leading-5.5 text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {action}
    </div>
  );
}

/** Round icon holder for states where the mascot does not belong. */
export function StateIcon({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "danger";
  children: ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex size-14 items-center justify-center rounded-full border [&_svg]:size-6",
        tone === "danger"
          ? "border-danger-soft-border bg-danger-soft text-danger-soft-foreground"
          : "bg-muted text-muted-foreground",
      )}
    >
      {children}
    </div>
  );
}

/** Centres a `StatePanel` when it replaces the whole page. */
export function StatePage({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-dvh items-center justify-center bg-background p-4">{children}</main>
  );
}

/** Nothing to show yet: say so in one sentence and offer one way forward. */
export function EmptyState({
  title,
  description,
  action,
  pose = "point",
  headingLevel,
  className,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  pose?: MeoCamPose;
  headingLevel?: 1 | 2 | 3;
  className?: string;
}) {
  return (
    <StatePanel
      visual={<MeoCam pose={pose} size={112} />}
      title={title}
      description={description}
      action={action}
      headingLevel={headingLevel}
      className={className}
    />
  );
}
