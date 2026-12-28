"use client";

import { useEffect, useId, useState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "@/components/ui/sonner";
import { TagColorPicker } from "@/components/ui/tag-color-picker";
import { useTranslation } from "@/lib/i18n/client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

import {
  useUpdateTag,
  useTagUsedColors,
} from "@karakeep/shared-react/hooks/tags";

const formSchema = z.object({
  name: z.string().trim().min(1, "Tag name is required"),
});

export function RenameTagModal({
  tag,
  open,
  setOpen,
}: {
  tag: { id: string; name: string; color?: string | null };
  open: boolean;
  setOpen: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const colorLabelId = useId();
  const { usedColors } = useTagUsedColors({ enabled: open });
  const [color, setColor] = useState<string | null>(tag.color ?? null);
  const disabledColors = new Set(
    Array.from(usedColors).filter(
      (color) => color !== tag.color?.toLowerCase(),
    ),
  );

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { name: tag.name },
  });

  useEffect(() => {
    if (open) {
      form.reset({ name: tag.name });
      setColor(tag.color ?? null);
    }
  }, [open, tag.name, tag.color, form]);

  const { mutate: updateTag, isPending } = useUpdateTag({
    onSuccess: () => {
      toast({ description: t("toasts.tags.updated") });
      setOpen(false);
    },
    onError: (e) => {
      toast({ variant: "destructive", description: e.message });
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if (!isOpen) {
          form.reset({ name: tag.name });
          setColor(tag.color ?? null);
        }
      }}
    >
      <DialogContent size="lg">
        <Form {...form}>
          <form
            className="contents"
            onSubmit={form.handleSubmit((values) => {
              updateTag({ tagId: tag.id, name: values.name, color });
            })}
          >
            <DialogHeader>
              <DialogTitle>{t("tags.edit_tag")}</DialogTitle>
            </DialogHeader>
            <DialogBody>
              <div className="py-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("tags.tag_name")}</FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t("tags.enter_tag_name")}
                          autoFocus
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
              <div className="pb-4">
                <Label
                  id={colorLabelId}
                  htmlFor={`${colorLabelId}-no-color`}
                  className="mb-2 block"
                >
                  {t("tags.tag_color")}
                </Label>
                <TagColorPicker
                  value={color}
                  onChange={setColor}
                  includeNoColor={true}
                  labelId={colorLabelId}
                  disabledColors={disabledColors}
                />
              </div>
            </DialogBody>
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="outline">
                  {t("actions.cancel")}
                </Button>
              </DialogClose>
              <ActionButton type="submit" loading={isPending}>
                {t("actions.save")}
              </ActionButton>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
