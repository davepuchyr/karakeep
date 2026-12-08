"use client";

import AllLists from "@/components/dashboard/sidebar/AllLists";
import { usePanesStore } from "@/lib/store/usePanesStore";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";

/**
 * The right rail's tree. This is today's `SecondarySidebar` body extracted
 * verbatim: the controlled `AllLists`, bound to pane B's list in the panes
 * store, with no bespoke column around it (ADR-0006 §2).
 */
export default function SecondaryLists({
  initialData,
}: {
  initialData: { lists: ZBookmarkList[] };
}) {
  const secondaryListId = usePanesStore((state) => state.secondaryListId);
  const setSecondaryListId = usePanesStore((state) => state.setSecondaryListId);

  return (
    <div className="min-h-0 flex-1">
      <AllLists
        initialData={initialData}
        selectedListId={secondaryListId}
        onSelectList={setSecondaryListId}
      />
    </div>
  );
}
