import { useState, useRef } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { FileUp, Check, AlertCircle } from "lucide-react";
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
import { cn } from "@/lib/utils";
import { parseExcelFile, parseCsvFile } from "@/shared/services/import-service";
import { importEntriesAtom, wordbookEntriesAtom } from "@/shared/state/wordbook";
import { ImportRow, WordbookEntry, defaultSm2State } from "@/shared/types/wordbook";

type ImportStatus = "idle" | "parsing" | "preview" | "importing" | "done";

export function ImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const [, importEntries] = useAtom(importEntriesAtom);
  const existingEntries = useAtomValue(wordbookEntriesAtom);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [status, setStatus] = useState<ImportStatus>("idle");
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [progress, setProgress] = useState(0);
  const [importedCount, setImportedCount] = useState(0);
  const [skippedCount, setSkippedCount] = useState(0);

  const existingWords = new Set(existingEntries.map((e) => e.word));

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setStatus("parsing");
    try {
      const parsed = file.name.endsWith(".csv")
        ? await parseCsvFile(file)
        : await parseExcelFile(file);
      setRows(parsed);
      setStatus("preview");
    } catch (error) {
      console.error(error);
      toast.error(t("wordbook.import_parse_error"));
      setStatus("idle");
    }
  };

  const handleImport = () => {
    if (rows.length === 0) return;

    setStatus("importing");
    setProgress(0);
    let imported = 0;
    let skipped = 0;

    const entries: WordbookEntry[] = [];
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];

      if (existingWords.has(row.word)) {
        skipped++;
        continue;
      }

      entries.push({
        word: row.word,
        tags: row.tags ? row.tags.split(/[,，]/).map((t) => t.trim()).filter(Boolean) : [],
        note: row.note || "",
        mastery: 0,
        addedAt: new Date().toISOString(),
        reviewCount: 0,
        lastReviewedAt: null,
        sm2: defaultSm2State(),
      });
      imported++;
      setProgress(Math.round(((i + 1) / rows.length) * 100));
    }

    if (entries.length > 0) {
      importEntries(entries);
    }

    setImportedCount(imported);
    setSkippedCount(skipped);
    setStatus("done");
  };

  const handleClose = () => {
    setStatus("idle");
    setRows([]);
    setProgress(0);
    setImportedCount(0);
    setSkippedCount(0);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("wordbook.import_title")}</DialogTitle>
          <DialogDescription>{t("wordbook.import_desc")}</DialogDescription>
        </DialogHeader>

        {status === "idle" && (
          <div className="flex flex-col items-center gap-4 py-8">
            <div
              className={cn(
                "flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-8 transition-colors cursor-pointer",
                "border-muted-foreground/25 hover:border-orange-400 hover:bg-orange-50/50"
              )}
              onClick={() => fileInputRef.current?.click()}
            >
              <FileUp className="size-8 text-muted-foreground" />
              <p className="text-sm font-medium">{t("wordbook.import_drop")}</p>
              <p className="text-xs text-muted-foreground">{t("wordbook.import_formats")}</p>
            </div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleFileSelect}
            />
          </div>
        )}

        {status === "parsing" && (
          <div className="flex flex-col items-center gap-2 py-8">
            <p className="text-sm">{t("wordbook.import_parsing")}</p>
          </div>
        )}

        {status === "preview" && (
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">{t("wordbook.import_preview", { count: rows.length })}</span>
            </div>
            <div className="max-h-[240px] overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="bg-muted sticky top-0">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">{t("wordbook.word")}</th>
                    <th className="px-3 py-2 text-left font-medium">{t("wordbook.tags")}</th>
                    <th className="px-3 py-2 text-left font-medium">{t("wordbook.note_short")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {rows.slice(0, 20).map((row, i) => {
                    const exists = existingWords.has(row.word);
                    return (
                      <tr key={i} className={cn(exists && "opacity-50 bg-muted/30")}>
                        <td className="px-3 py-1.5">
                          <div className="flex items-center gap-1">
                            {row.word}
                            {exists && <AlertCircle className="size-3 text-muted-foreground" />}
                          </div>
                        </td>
                        <td className="px-3 py-1.5 text-muted-foreground text-xs">{row.tags || "—"}</td>
                        <td className="px-3 py-1.5 text-muted-foreground text-xs">{row.note || "—"}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {rows.length > 20 && (
                <p className="text-xs text-muted-foreground text-center py-2">
                  {t("wordbook.import_more_rows", { count: rows.length - 20 })}
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={handleClose}>{t("common.cancel")}</Button>
              <Button onClick={handleImport}>{t("wordbook.import_button")}</Button>
            </DialogFooter>
          </div>
        )}

        {status === "importing" && (
          <div className="flex flex-col gap-3 py-4">
            <p className="text-sm">{t("wordbook.importing")}</p>
            <Progress value={progress} className="h-2" />
            <p className="text-xs text-muted-foreground text-right">{progress}%</p>
          </div>
        )}

        {status === "done" && (
          <div className="flex flex-col items-center gap-3 py-6">
            <Check className="size-10 text-green-500" />
            <p className="font-medium">{t("wordbook.import_done")}</p>
            <div className="text-sm text-muted-foreground">
              <p>{t("wordbook.imported_count", { count: importedCount })}</p>
              {skippedCount > 0 && <p>{t("wordbook.skipped_count", { count: skippedCount })}</p>}
            </div>
            <Button onClick={handleClose}>{t("common.done")}</Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
