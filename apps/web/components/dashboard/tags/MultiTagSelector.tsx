import React from "react";
import useBulkTagActionsStore from "@/lib/bulkTagActions";
import { tagColorStyle } from "@/lib/tagColor";
import { cn } from "@/lib/utils";
import { Check } from "lucide-react";

import { tagPaletteEntry } from "@karakeep/shared/utils/tagPalette";

export const MultiTagSelector = React.memo(function MultiTagSelector({
  id,
  name,
  count,
  color,
}: {
  id: string;
  name: string;
  count: number;
  color?: string | null;
}) {
  const toggleTag = useBulkTagActionsStore((state) => state.toggleTag);
  const isSelected = useBulkTagActionsStore((state) => state.isTagSelected(id));
  const colorEntry = tagPaletteEntry(color);
  const colored = colorEntry !== undefined && !isSelected;

  const pill = (
    <div className="group relative flex">
      <button
        className={
          isSelected
            ? "inline-flex items-center gap-2 rounded-full border border-primary/40 bg-primary/10 py-1 pl-3 pr-1 text-sm font-medium text-foreground transition-colors dark:border-primary/50 dark:bg-primary/15"
            : colored
              ? "inline-flex items-center gap-2 rounded-full border border-transparent py-1 pl-3 pr-1 text-sm font-medium transition-[filter] hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-foreground focus-visible:ring-offset-2 focus-visible:ring-offset-background dark:hover:brightness-110"
              : "inline-flex items-center gap-2 rounded-full border border-border bg-secondary/60 py-1 pl-3 pr-1 text-sm font-medium text-foreground transition-colors hover:border-foreground/15 hover:bg-secondary dark:border-white/[0.06] dark:bg-white/[0.04] dark:hover:border-white/[0.12] dark:hover:bg-white/[0.08]"
        }
        style={colored ? tagColorStyle(color) : undefined}
        data-id={id}
        onClick={() => toggleTag(id)}
      >
        {isSelected && colorEntry && (
          <span
            aria-hidden
            className="size-2.5 shrink-0 rounded-full ring-1 ring-inset ring-black/10 dark:ring-white/15"
            style={{ backgroundColor: colorEntry.bg }}
          />
        )}
        {name}
        <span
          className={
            isSelected
              ? "min-w-6 rounded-full bg-primary/15 px-1.5 py-0.5 text-center text-xs tabular-nums text-foreground transition-colors dark:bg-primary/25"
              : colored
                ? "min-w-6 rounded-full px-1.5 py-0.5 text-center text-xs tabular-nums"
                : "min-w-6 rounded-full bg-background px-1.5 py-0.5 text-center text-xs tabular-nums text-muted-foreground transition-colors group-hover:text-foreground dark:bg-white/[0.06]"
          }
          style={
            colored && colorEntry
              ? { backgroundColor: colorEntry.fg, color: colorEntry.bg }
              : undefined
          }
        >
          {count}
        </span>
        <div
          className={cn(
            "absolute -right-1.5 -top-1.5 flex size-4 items-center justify-center rounded-full border shadow-sm transition-colors",
            isSelected
              ? "border-primary bg-primary text-primary-foreground"
              : "border-border bg-background text-transparent group-hover:text-muted-foreground dark:border-white/20 dark:bg-card",
          )}
        >
          <Check className="size-3" strokeWidth={3} />
        </div>
      </button>
    </div>
  );

  return pill;
});
