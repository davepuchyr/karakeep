"use client";

import AllLists from "@/components/dashboard/sidebar/AllLists";
import { Separator } from "@/components/ui/separator";
import { useDualLayout, usePanesStore } from "@/lib/store/usePanesStore";

import type { ZBookmarkList } from "@karakeep/shared/types/lists";

/**
 * The second sidebar. Only rendered in dual mode, and its tree is the
 * controlled variant: selecting a row sets pane B's list instead of navigating
 * the main route (AC-A1/AC-A2).
 */
export default function SecondarySidebar({
  initialData,
}: {
  initialData: { lists: ZBookmarkList[] };
}) {
  const isDual = useDualLayout();
  const secondaryListId = usePanesStore((state) => state.secondaryListId);
  const setSecondaryListId = usePanesStore((state) => state.setSecondaryListId);

  if (!isDual) {
    return null;
  }

  return (
    <div className="hidden flex-none sm:flex">
      <aside className="flex h-[calc(100vh-64px)] w-60 flex-col gap-5 p-4 xl:w-72">
        <Separator />
        <div className="min-h-0 flex-1">
          <AllLists
            initialData={initialData}
            selectedListId={secondaryListId}
            onSelectList={setSecondaryListId}
          />
        </div>
      </aside>
    </div>
  );
}
