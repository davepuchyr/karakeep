"use client";

import { createContext, useContext } from "react";
import useBulkActionsStore from "@/lib/bulkActions";

/**
 * Lets a grid opt out of the global bulk-selection store without touching the
 * store itself (ADR-0002). `undefined` means "use the global state"; `false`
 * makes every consumer below the provider behave as if bulk edit is off.
 */
const BulkEditEnabledContext = createContext<boolean | undefined>(undefined);

export function BulkEditEnabledProvider({
  enabled,
  children,
}: {
  enabled: boolean | undefined;
  children: React.ReactNode;
}) {
  return (
    <BulkEditEnabledContext.Provider value={enabled}>
      {children}
    </BulkEditEnabledContext.Provider>
  );
}

export function useBulkEditEnabled(): boolean {
  const override = useContext(BulkEditEnabledContext);
  const global = useBulkActionsStore((state) => state.isBulkEditEnabled);
  return override ?? global;
}
