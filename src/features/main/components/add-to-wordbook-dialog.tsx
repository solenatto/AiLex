import { useState } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { BookMarked } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { addWordbookEntryAtom, wordbookEntriesAtom } from "@/shared/state/wordbook";

export function AddToWordbookDialog({
  word,
  open,
  onOpenChange,
}: {
  word: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const entries = useAtomValue(wordbookEntriesAtom);
  const [, addEntry] = useAtom(addWordbookEntryAtom);

  const [tags, setTags] = useState("");
  const [note, setNote] = useState("");

  const alreadyInWordbook = entries.some((e) => e.word === word);

  const handleSave = () => {
    if (alreadyInWordbook) {
      toast.error(t("wordbook.already_in_wordbook"));
      return;
    }
    addEntry({
      word,
      tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
      note: note.trim(),
    });
    toast.success(t("wordbook.added_success", { word }));
    setTags("");
    setNote("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t("wordbook.add_title")}</DialogTitle>
          <DialogDescription>{word}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          {alreadyInWordbook && (
            <p className="text-xs text-destructive">{t("wordbook.already_in_wordbook")}</p>
          )}
          <div className="grid gap-2">
            <Label>{t("wordbook.tags")}</Label>
            <Input
              placeholder={t("wordbook.tags_placeholder")}
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>
          <div className="grid gap-2">
            <Label>{t("wordbook.note")}</Label>
            <Textarea
              placeholder={t("wordbook.note_placeholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>{t("common.cancel")}</Button>
          <Button onClick={handleSave} disabled={alreadyInWordbook}>
            <BookMarked className="mr-2 size-4" />
            {t("wordbook.add_button")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
