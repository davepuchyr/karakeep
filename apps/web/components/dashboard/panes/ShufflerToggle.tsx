"use client";

import SidebarItem from "@/components/shared/sidebar/SidebarItem";
import { useTranslation } from "@/lib/i18n/client";
import { usePanesStore } from "@/lib/store/usePanesStore";
import { Columns2 } from "lucide-react";

/**
 * The Shuffler row. Rendered through `Sidebar`'s `navInsertAfter` slot so it
 * sits directly under Archive. It is a client component because the dual-mode
 * state lives in a client-only store, while the sidebar around it is a server
 * component. Enter-only: a click while dual is a no-op (ADR-0012 D-3).
 */
export default function ShufflerToggle() {
  const { t } = useTranslation();
  const isDual = usePanesStore((state) => state.isDual);
  const enterDual = usePanesStore((state) => state.enterDual);

  return (
    <SidebarItem
      className="hidden xl:block"
      name={t("shuffler.toggle")}
      logo={<Columns2 size={18} />}
      // Never navigated to: `onSelect` swaps the row's Link for a button.
      path="/dashboard/shuffler"
      active={isDual}
      onSelect={enterDual}
    />
  );
}
