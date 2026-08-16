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

/**
 * Label + hint pair for the writing guide. Requires an ancestor named
 * container `@container/guide` (the guide-pane wrapper): the pair stacks when
 * the pane is narrow and rows when it is at least 272px wide, so iPad 3-col
 * panes never clip the hint text. Outside such a container it stays stacked.
 */
export function LabeledHint({ label, text }: { label: string; text: string }) {
  return (
    <div className="flex flex-col gap-1.5 @min-[272px]/guide:flex-row">
      <span className="w-auto @min-[272px]/guide:w-32 @min-[272px]/guide:shrink-0 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </span>
      <span className="min-w-0 break-words text-muted-foreground">{text}</span>
    </div>
  );
}
