"use client";

import { usePathname } from "next/navigation";

import { useActivePane } from "@/lib/hooks/useActivePane";
import type { PaneId } from "@/lib/hooks/useActivePane";
import { usePaneDropTarget } from "@/lib/hooks/usePaneDropTarget";
import {
  ROUTED_LIST_PATH,
  useDualLayout,
  usePanesStore,
} from "@/lib/store/usePanesStore";
import { cn } from "@/lib/utils";

import { useBookmarkLists } from "@karakeep/shared-react/hooks/lists";

function PaneContainer({
  pane,
  targetListId,
  className,
  children,
}: {
  pane: PaneId;
  /** The list this pane shows; `null` when nothing resolves (D-3). */
  targetListId: string | null;
  className?: string;
  children: React.ReactNode;
}) {
  const { isActivePane, activate } = useActivePane(pane);
  const { isDropTarget, isOver, dropProps } = usePaneDropTarget({
    listId: targetListId,
  });
  // Same cache the hook reads, so this costs no request.
  const { data } = useBookmarkLists();
  const targetName = isDropTarget
    ? (data?.data.find((list) => list.id === targetListId)?.name ?? null)
    : null;

  return (
    <section
      data-pane={pane}
      className={cn(
        "relative flex min-h-0 min-w-0 basis-1/2 flex-col overflow-hidden p-4 transition-shadow duration-150",
        isOver
          ? "ring-2 ring-primary"
          : isActivePane && "ring-1 ring-inset ring-muted-foreground/70",
        className,
      )}
      onPointerDownCapture={activate}
      onFocusCapture={activate}
      {...dropProps}
    >
      {isOver && targetName && (
        <div className="pointer-events-none absolute inset-x-0 top-2 z-10 flex justify-center">
          <span className="rounded-full bg-primary px-3 py-1 text-xs font-medium text-primary-foreground">
            → {targetName}
          </span>
        </div>
      )}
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
  const pathname = usePathname();
  const secondaryListId = usePanesStore((s) => s.secondaryListId);

  // Pane A is whatever the routed list id says; the same matcher the panes
  // store uses to mirror-on-enable (ADR-0009 D-2).
  const routedListId = ROUTED_LIST_PATH.exec(pathname)?.[1] ?? null;

  if (!isDual) {
    return <div className="min-h-30 container p-4">{children}</div>;
  }

  return (
    <div className="flex h-full min-h-0 w-full">
      <PaneContainer
        pane="left"
        targetListId={routedListId}
        className="border-e border-border"
      >
        {children}
      </PaneContainer>
      <PaneContainer pane="right" targetListId={secondaryListId}>
        {secondaryPane}
      </PaneContainer>
    </div>
  );
}
