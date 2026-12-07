"use client";

import { useMemo } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Toggle } from "@/components/ui/toggle";
import {
  Tooltip,
  TooltipContent,
  TooltipPortal,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useTranslation } from "@/lib/i18n/client";
import { useRevealPrivate } from "@/lib/privacy";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, MoreHorizontal, Sparkles } from "lucide-react";

import { useTRPC } from "@karakeep/shared-react/trpc";
import { parseSearchQuery } from "@karakeep/shared/searchQueryParser";
import { ZBookmarkList } from "@karakeep/shared/types/lists";

import QueryExplainerTooltip from "../search/QueryExplainerTooltip";
import { ListOptions } from "./ListOptions";
import {
  ListCollaboratorsIcons,
  ListPrivacyLabel,
} from "./ListHeaderComponents";

export default function ListHeader({
  initialData,
  trailing,
}: {
  initialData: ZBookmarkList;
  trailing?: React.ReactNode;
}) {
  const api = useTRPC();
  const { t } = useTranslation();
  const router = useRouter();
  const { reveal, setReveal } = useRevealPrivate();
  const revealLabel = reveal
    ? t("privacy.reveal_hide")
    : t("privacy.reveal_show");
  const { data: list, error } = useQuery(
    api.lists.get.queryOptions(
      {
        listId: initialData.id,
      },
      {
        initialData,
      },
    ),
  );

  const { data: statsData } = useQuery(
    api.lists.stats.queryOptions(undefined, {
      placeholderData: keepPreviousData,
    }),
  );
  const itemCount = statsData?.stats.get(list.id);

  const parsedQuery = useMemo(() => {
    if (!list.query) {
      return null;
    }
    return parseSearchQuery(list.query);
  }, [list.query]);

  if (error) {
    // This is usually exercised during list deletions.
    if (error.data?.code == "NOT_FOUND") {
      router.push("/dashboard/lists");
    }
  }

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex min-w-0 flex-1 items-start gap-4">
        <span className="flex size-16 shrink-0 items-center justify-center rounded-2xl bg-muted text-4xl">
          {list.icon}
        </span>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-semibold leading-tight">
            {list.name}
          </h1>
          {list.description && (
            <p className="mt-1 text-muted-foreground">{list.description}</p>
          )}
          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
            {itemCount !== undefined && (
              <>
                <span>{t("lists.items_count", { count: itemCount })}</span>
                <span aria-hidden>·</span>
              </>
            )}
            <ListPrivacyLabel list={list} />
            {parsedQuery && (
              <>
                <span aria-hidden>·</span>
                <QueryExplainerTooltip
                  parsedSearchQuery={parsedQuery}
                  trigger={
                    <button
                      type="button"
                      className="inline-flex cursor-help items-center gap-1 transition-colors hover:text-foreground"
                    >
                      <Sparkles className="size-3.5" />
                      {t("lists.smart_list")}
                    </button>
                  }
                />
              </>
            )}
            <ListCollaboratorsIcons list={list} />
            {trailing}
          </div>
        </div>
      </div>
      <div className="flex shrink-0 items-center">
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
        <ListOptions list={list}>
          <Button variant="ghost">
            <MoreHorizontal className="size-6" />
          </Button>
        </ListOptions>
      </div>
    </div>
  );
}
