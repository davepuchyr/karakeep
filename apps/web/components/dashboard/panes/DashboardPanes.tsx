"use client";

import { useActivePane } from "@/lib/hooks/useActivePane";
import type { PaneId } from "@/lib/hooks/useActivePane";
import { useDualLayout } from "@/lib/store/usePanesStore";
import { cn } from "@/lib/utils";

function PaneContainer({
  pane,
  className,
  children,
}: {
  pane: PaneId;
  className?: string;
  children: React.ReactNode;
}) {
  const { isActivePane, activate } = useActivePane(pane);

  return (
    <section
      data-pane={pane}
      className={cn(
        "flex min-h-0 min-w-0 basis-1/2 flex-col overflow-hidden p-4 transition-shadow duration-150",
        isActivePane && "ring-1 ring-inset ring-muted-foreground/70",
        className,
      )}
      onPointerDownCapture={activate}
      onFocusCapture={activate}
    >
      <div className="sidebar-scrollbar min-h-0 flex-1 overflow-y-auto [scrollbar-gutter:stable_both-edges]">
        {children}
      </div>
    </section>
  );
}

/**
 * Switches between today's single-pane content wrapper and the dual-mode pane
 * row. The dual row is the only flex container: `main` stays a block box so
 * the demo banner, mobile strip and modal keep stacking normally.
 */
export default function DashboardPanes({
  children,
  secondaryPane,
}: {
  children: React.ReactNode;
  secondaryPane: React.ReactNode;
}) {
  const isDual = useDualLayout();

  if (!isDual) {
    return <div className="min-h-30 container p-4">{children}</div>;
  }

  return (
    <div className="flex h-full min-h-0 w-full">
      <PaneContainer pane="left" className="border-e border-border">
        {children}
      </PaneContainer>
      <PaneContainer pane="right">{secondaryPane}</PaneContainer>
    </div>
  );
}
