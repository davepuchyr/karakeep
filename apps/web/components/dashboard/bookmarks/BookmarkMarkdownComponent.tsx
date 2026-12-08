import dynamic from "next/dynamic";
import { MarkdownReadonly } from "@/components/ui/markdown/markdown-readonly";
import { toast } from "@/components/ui/sonner";
import { useTranslation } from "@/lib/i18n/client";

import { useUpdateBookmark } from "@karakeep/shared-react/hooks/bookmarks";

// Lexical is large, and only needed once someone edits.
const MarkdownEditor = dynamic(
  () => import("@/components/ui/markdown/markdown-editor"),
);

export function BookmarkMarkdownComponent({
  children: bookmark,
  readOnly = true,
  className,
  disableNativeDrag = false,
}: {
  children: {
    id: string;
    content: {
      text: string;
    };
  };
  readOnly?: boolean;
  className?: string;
  // The note is rendered inside a drag source: its links must not start a
  // native drag.
  disableNativeDrag?: boolean;
}) {
  const { t } = useTranslation();
  const { mutate: updateBookmarkMutator, isPending } = useUpdateBookmark({
    onSuccess: () => {
      toast({
        description: t("toasts.bookmarks.note_updated"),
      });
    },
    onError: () => {
      toast({
        description: t("common.something_went_wrong"),
        variant: "destructive",
      });
    },
  });

  const onSave = (text: string) => {
    updateBookmarkMutator({
      bookmarkId: bookmark.id,
      text,
    });
  };

  return (
    <div className="h-full">
      {readOnly ? (
        <MarkdownReadonly
          onSave={onSave}
          className={className}
          disableNativeDrag={disableNativeDrag}
        >
          {bookmark.content.text}
        </MarkdownReadonly>
      ) : (
        <MarkdownEditor onSave={onSave} isSaving={isPending}>
          {bookmark.content.text}
        </MarkdownEditor>
      )}
    </div>
  );
}
