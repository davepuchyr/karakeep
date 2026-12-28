"use client";

import { useEffect, useId, useState } from "react";
import { ActionButton } from "@/components/ui/action-button";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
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
import { Plus } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";

import {
  useCreateTag,
  useTagUsedColors,
} from "@karakeep/shared-react/hooks/tags";
import { suggestTagColor } from "@karakeep/shared/utils/tagPalette";

const formSchema = z.object({
  name: z.string().trim().min(1, "Tag name is required"),
});

export function CreateTagModal() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const colorLabelId = useId();
  const { usedColors } = useTagUsedColors({ enabled: open });
  const [color, setColor] = useState(() => suggestTagColor(""));
  const [picked, setPicked] = useState(false);

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
    },
  });

  const nameValue = form.watch("name");

  useEffect(() => {
    if (!picked) {
      setColor(suggestTagColor(nameValue ?? "", usedColors));
    }
  }, [nameValue, picked, usedColors]);

  const resetColorState = () => {
    setPicked(false);
    setColor(suggestTagColor("", usedColors));
  };

  const { mutate: createTag, isPending } = useCreateTag({
    onSuccess: () => {
      toast({
        description: t("toasts.tags.created"),
      });
      setOpen(false);
      form.reset();
      resetColorState();
    },
    onError: (e) => {
      if (e.data?.code === "BAD_REQUEST") {
        if (e.data.zodError) {
          toast({
            variant: "destructive",
            description: Object.values(e.data.zodError.fieldErrors)
              .flat()
              .join("\n"),
          });
        } else {
          toast({
            variant: "destructive",
            description: e.message,
          });
        }
      } else {
        toast({
          variant: "destructive",
          title: t("common.something_went_wrong"),
          description: t("toasts.tags.failed_to_create"),
        });
      }
    },
  });

  return (
    <Dialog
      open={open}
      onOpenChange={(isOpen) => {
        setOpen(isOpen);
        if (!isOpen) {
          form.reset();
          resetColorState();
        }
      }}
    >
      <DialogTrigger asChild>
        <Button variant="outline" className="bg-background">
          <Plus className="size-4" />
          {t("tags.create_tag")}
        </Button>
      </DialogTrigger>
      <DialogContent size="lg">
        <Form {...form}>
          <form
            className="contents"
            onSubmit={form.handleSubmit((values) => {
              createTag({ name: values.name, color });
            })}
          >
            <DialogHeader>
              <DialogTitle>{t("tags.create_tag")}</DialogTitle>
              <DialogDescription>
                {t("tags.create_tag_description")}
              </DialogDescription>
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
                <Label id={colorLabelId} className="mb-2 block">
                  {t("tags.tag_color")}
                </Label>
                <TagColorPicker
                  value={color}
                  onChange={(value) => {
                    if (value !== null) {
                      setColor(value);
                      setPicked(true);
                    }
                  }}
                  includeNoColor={false}
                  labelId={colorLabelId}
                  disabledColors={usedColors}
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
                {t("actions.create")}
              </ActionButton>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
