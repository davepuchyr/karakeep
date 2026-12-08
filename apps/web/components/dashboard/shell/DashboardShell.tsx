"use client";

import { Suspense } from "react";
import ErrorFallback from "@/components/dashboard/ErrorFallback";
import SecondaryBookmarksPane from "@/components/dashboard/bookmarks/SecondaryBookmarksPane";
import DashboardPanes from "@/components/dashboard/panes/DashboardPanes";
import { Separator } from "@/components/ui/separator";
import LoadingSpinner from "@/components/ui/spinner";
import ValidAccountCheck from "@/components/utils/ValidAccountCheck";
import { useDualLayout } from "@/lib/store/usePanesStore";
import { ErrorBoundary } from "react-error-boundary";

/**
 * The dashboard chrome, in either its single-pane or its dual-mode form
 * (ADR-0006). Everything here is pre-rendered on the server and passed in as
 * nodes, so this client component only decides which tree to mount. It never
 * imports server-only modules and never receives `items` (a function).
 */
export default function DashboardShell({
  header,
  compactHeader,
  sidebar,
  secondarySidebar,
  sidebarBrand,
  mobileSidebar,
  modal,
  demoBanner,
  children,
}: {
  /** Full-width header with the logo, single-pane only. */
  header: React.ReactNode;
  /** Centre-column header without the logo, dual mode only. */
  compactHeader: React.ReactNode;
  /** Left rail's sidebar. */
  sidebar: React.ReactNode;
  /** Right rail's sidebar (controlled tree). */
  secondarySidebar: React.ReactNode;
  /** Logo row stacked on top of each rail, dual mode only. */
  sidebarBrand: React.ReactNode;
  mobileSidebar: React.ReactNode;
  modal?: React.ReactNode;
  /** Rendered inside `main` above the panes; `null` when demo mode is off. */
  demoBanner?: React.ReactNode;
  children: React.ReactNode;
}) {
  const isDual = useDualLayout();

  const main = (
    <main className="flex-1 bg-panel sm:mb-2 sm:me-2 sm:min-h-0 sm:overflow-y-auto sm:rounded-xl sm:border">
      {demoBanner}
      <div className="block w-full sm:hidden">
        {mobileSidebar}
        <Separator />
      </div>
      {modal}
      <DashboardPanes secondaryPane={<SecondaryBookmarksPane />}>
        <ErrorBoundary fallback={<ErrorFallback />}>
          <Suspense fallback={<LoadingSpinner />}>{children}</Suspense>
        </ErrorBoundary>
      </DashboardPanes>
    </main>
  );

  if (!isDual) {
    return (
      <div className="sm:fixed sm:inset-0 sm:overflow-hidden">
        {header}
        <div className="flex min-h-[calc(100vh-64px)] w-full flex-col sm:h-[calc(100dvh-64px)] sm:flex-row sm:overflow-hidden">
          <ValidAccountCheck />
          <div className="hidden flex-none sm:flex">{sidebar}</div>
          {main}
        </div>
      </div>
    );
  }

  return (
    <div className="sm:fixed sm:inset-0 sm:overflow-hidden">
      <ValidAccountCheck />
      <div className="flex h-[100dvh] w-full sm:overflow-hidden">
        <div className="hidden flex-none flex-col sm:flex">
          {sidebarBrand}
          {sidebar}
        </div>
        <div className="flex min-w-0 flex-1 flex-col">
          {compactHeader}
          <main className="min-h-0 flex-1 bg-panel sm:mb-2 sm:me-2 sm:min-h-0 sm:overflow-y-auto sm:rounded-xl sm:border">
            {demoBanner}
            <div className="block w-full sm:hidden">
              {mobileSidebar}
              <Separator />
            </div>
            {modal}
            <DashboardPanes secondaryPane={<SecondaryBookmarksPane />}>
              <ErrorBoundary fallback={<ErrorFallback />}>
                <Suspense fallback={<LoadingSpinner />}>{children}</Suspense>
              </ErrorBoundary>
            </DashboardPanes>
          </main>
        </div>
        <div className="hidden flex-none flex-col sm:flex">
          {sidebarBrand}
          {secondarySidebar}
        </div>
      </div>
    </div>
  );
}
