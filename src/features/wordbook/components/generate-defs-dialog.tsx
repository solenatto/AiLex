import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";

interface GenerateDefsDialogProps {
  open: boolean;
  generating: boolean;
  progress: number;
  total: number;
  onClose: () => void;
}

export function GenerateDefsDialog({
  open,
  generating,
  progress,
  total,
  onClose,
}: GenerateDefsDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && !generating) onClose();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("wordbook.generating_defs_title")}</DialogTitle>
          <DialogDescription>
            {t("wordbook.generating_defs_desc", { current: progress, total })}
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3 py-2">
          <Progress
            value={total > 0 ? (progress / total) * 100 : 0}
            className="h-2"
          />
          <p className="text-xs text-muted-foreground text-right">
            {progress} / {total}
          </p>
        </div>
        {!generating && (
          <DialogFooter>
            <Button onClick={onClose}>{t("common.done")}</Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}
