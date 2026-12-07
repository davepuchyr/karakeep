"use client";

import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipPortal,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/client";
import { Lock, Eye, EyeOff } from "lucide-react";

import { cn } from "@/lib/utils";

import { isPrivateBookmark } from "@/lib/privacy";
import { useRevealPrivate } from "@/lib/privacy-reveal";

/**
 * The reveal toggle shared by the list header and the search surface. It reads
 * the single privacy store, so every mounted instance flips together.
 */
export function PrivacyRevealToggle() {
  const { t } = useTranslation();
  const { reveal, setReveal } = useRevealPrivate();
  const revealLabel = reveal
    ? t("privacy.reveal_hide")
    : t("privacy.reveal_show");

  return (
    <Tooltip delayDuration={100}>
      <TooltipTrigger asChild>
        <Toggle
          variant="outline"
          size="default"
          className="w-10 px-0 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground data-[state=on]:hover:bg-primary"
          pressed={reveal}
          onPressedChange={setReveal}
          aria-label={revealLabel}
        >
          {reveal ? (
            <Eye className="size-4 text-muted-foreground" />
          ) : (
            <EyeOff className="size-4 text-muted-foreground" />
          )}
        </Toggle>
      </TooltipTrigger>
      <TooltipPortal>
        <TooltipContent>{revealLabel}</TooltipContent>
      </TooltipPortal>
    </Tooltip>
  );
}

interface PrivacyBadgeProps {
  bookmark: { tags?: readonly { name: string }[] };
  className?: string;
}

/**
 * The 16px indicator column that sits before the title in list and compact
 * layouts. It renders on every row — empty for untagged bookmarks — so the
 * title's x position is identical whether or not a row is private (AC-B6).
 */
export function PrivacyColumn({ bookmark, className }: PrivacyBadgeProps) {
  const { t } = useTranslation();
  const isPrivate = isPrivateBookmark(bookmark);

  return (
    <span
      className={cn(
        "mt-0.5 flex w-4 shrink-0 items-center justify-center text-muted-foreground",
        className,
      )}
      {...(isPrivate
        ? { role: "img", "aria-label": t("privacy.badge") }
        : { "aria-hidden": true })}
    >
      {isPrivate && <Lock className="size-3.5" aria-hidden />}
    </span>
  );
}

/**
 * The corner lock for grid and masonry cards. Grid cards have no title rail to
 * align to, so they get a floating badge instead of the column.
 */
export function PrivacyBadge({ bookmark, className }: PrivacyBadgeProps) {
  const { t } = useTranslation();

  if (!isPrivateBookmark(bookmark)) {
    return null;
  }

  return (
    <span
      role="img"
      aria-label={t("privacy.badge")}
      className={cn(
        "pointer-events-none absolute left-1.5 top-1.5 z-40 flex size-5 items-center justify-center rounded border bg-background/90 text-foreground shadow-sm backdrop-blur-sm",
        className,
      )}
    >
      <Lock className="size-3" aria-hidden />
    </span>
  );
}
