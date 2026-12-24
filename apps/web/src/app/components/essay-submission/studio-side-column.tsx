import type { ReactNode, Ref } from "react";
import { Panel, type ImperativePanelHandle } from "react-resizable-panels";
import { cn } from "../ui/utils";

interface StudioSideColumnProps {
  id: string;
  order: number;
  side: "left" | "right";
  title: string;
  defaultSize: number;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  /** Uses `Panel` directly: the shared `ResizablePanel` cannot forward a ref. */
  panelRef: Ref<ImperativePanelHandle>;
  children: ReactNode;
}

/** A column beside the editor that can be dragged or toggled shut. */
export function StudioSideColumn({
  id,
  order,
  side,
  title,
  defaultSize,
  collapsed,
  onCollapsedChange,
  panelRef,
  children,
}: StudioSideColumnProps) {
  return (
    <Panel
      ref={panelRef}
      id={id}
      order={order}
      data-slot="resizable-panel"
      defaultSize={defaultSize}
      minSize={15}
      collapsible
      collapsedSize={0}
      onCollapse={() => onCollapsedChange(true)}
      onExpand={() => onCollapsedChange(false)}
    >
      <aside
        aria-label={title}
        // A shut column keeps its content, so hide it from Tab and screen readers too.
        className={cn(
          "flex h-full w-full flex-col bg-muted/40",
          side === "left" ? "border-r" : "border-l",
          collapsed && "invisible",
        )}
      >
        <h2 className="flex h-11 shrink-0 items-center border-b px-4 text-sm font-semibold">{title}</h2>
        <div className="min-h-0 flex-1">{children}</div>
      </aside>
    </Panel>
  );
}
