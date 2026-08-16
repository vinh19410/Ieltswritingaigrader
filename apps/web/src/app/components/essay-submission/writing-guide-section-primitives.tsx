import type { ReactNode } from "react";

/**
 * Shared presentation primitives for the writing guide panel. Extracted so
 * the Task 1/Task 2 section views can reuse them without importing the panel
 * (dependency stays one-way: panel → primitives, views → primitives).
 */

export function GuideSection({
  title,
  color,
  children,
}: {
  title: string;
  color: string;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1">
      <h4 className={`font-medium ${color}`}>{title}</h4>
      <div className="text-muted-foreground pl-2 border-l-2 border-muted">
        {children}
      </div>
    </div>
  );
}

export function LabeledHint({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex gap-1.5">
      <span className="w-32 shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="text-muted-foreground">{text}</span>
    </div>
  );
}
