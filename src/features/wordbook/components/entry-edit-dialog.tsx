import { useState, useEffect } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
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
import { wordbookEntriesAtom, updateWordbookEntryAtom, setMasteryAtom } from "@/shared/state/wordbook";
import { MASTERY_LABELS, MasteryLevel } from "@/shared/types/wordbook";
import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

export function EntryEditDialog({
  word,
  onClose,
}: {
  word: string | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const entries = useAtomValue(wordbookEntriesAtom);
  const [, updateEntry] = useAtom(updateWordbookEntryAtom);
  const [, setMastery] = useAtom(setMasteryAtom);

  const [note, setNote] = useState("");
  const [tags, setTags] = useState("");
  const [mastery, setLocalMastery] = useState<MasteryLevel>(0);

  const existingEntry = word
    ? entries.find((e) => e.word === word)
    : null;

  useEffect(() => {
    if (existingEntry) {
      setNote(existingEntry.note);
      setTags(existingEntry.tags.join(", "));
      setLocalMastery(existingEntry.mastery);
    }
  }, [existingEntry]);

  const handleSave = () => {
    if (!word || !existingEntry) return;
    updateEntry({
      word,
      note: note.trim(),
      tags: tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean),
    });
    toast.success(t("wordbook.entry_updated"));
    onClose();
  };

  const handleMasteryClick = (level: MasteryLevel) => {
    if (!word) return;
    setLocalMastery(level);
    setMastery({ word, mastery: level });
  };

  return (
    <Dialog open={!!word} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{word}</DialogTitle>
          <DialogDescription>{t("wordbook.edit_entry_desc")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4 py-4">
          <div className="grid gap-2">
            <Label>{t("wordbook.mastery")}</Label>
            <div className="flex items-center gap-1">
              {[0, 1, 2, 3, 4].map((level) => (
                <button
                  key={level}
                  className="p-1 hover:bg-muted rounded transition-colors"
                  onClick={() => handleMasteryClick(level as MasteryLevel)}
                  title={MASTERY_LABELS[level as MasteryLevel]}
                >
                  <Star
                    className={cn(
                      "size-5 transition-colors",
                      level <= mastery
                        ? "fill-orange-400 text-orange-400"
                        : "text-muted-foreground/40"
                    )}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm text-muted-foreground">
                {MASTERY_LABELS[mastery]}
              </span>
            </div>
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-tags">{t("wordbook.tags")}</Label>
            <Input
              id="edit-tags"
              placeholder={t("wordbook.tags_placeholder")}
              value={tags}
              onChange={(e) => setTags(e.target.value)}
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="edit-note">{t("wordbook.note")}</Label>
            <Textarea
              id="edit-note"
              placeholder={t("wordbook.note_placeholder")}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{t("common.cancel")}</Button>
          <Button onClick={handleSave}>{t("common.save")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
