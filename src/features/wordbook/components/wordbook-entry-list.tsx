import { useRef } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import { useTranslation } from "react-i18next";
import { BookMarked, CalendarClock, Pencil, Trash2, FileText } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { WordbookEntry, isDue } from "@/shared/types/wordbook";

interface WordbookEntryListProps {
  entries: WordbookEntry[];
  selectedWords: Set<string>;
  defStatus: Map<string, boolean>;
  checkingDefs: boolean;
  formattedDueDate: (isoDate: string) => string;
  onToggleSelect: (word: string) => void;
  onEdit: (word: string) => void;
  onDelete: (word: string) => void;
}

// Each row is a fixed 72px so the virtualizer can calculate offsets cheaply.
const ROW_HEIGHT = 72;

export function WordbookEntryList({
  entries,
  selectedWords,
  defStatus,
  checkingDefs,
  formattedDueDate,
  onToggleSelect,
  onEdit,
  onDelete,
}: WordbookEntryListProps) {
  const { t } = useTranslation();
  const parentRef = useRef<HTMLDivElement>(null);

  const virtualizer = useVirtualizer({
    count: entries.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => ROW_HEIGHT,
    overscan: 8,
  });

  if (entries.length === 0) {
    return (
      <Card>
        <CardContent className="p-0">
          <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
            <BookMarked className="size-8 mb-2 opacity-50" />
            <p>{t("wordbook.empty_state")}</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-0">
        {/* Scrollable viewport — max height keeps the list contained on screen */}
        <div
          ref={parentRef}
          className="overflow-auto"
          style={{ maxHeight: "calc(100vh - 280px)" }}
        >
          {/* Total scroll height */}
          <div
            style={{ height: virtualizer.getTotalSize(), position: "relative" }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const entry = entries[virtualRow.index];
              const entryDue = entry.sm2 && isDue(entry.sm2);
              const dueText = entry.sm2 ? formattedDueDate(entry.sm2.dueDate) : "—";
              const isSelected = selectedWords.has(entry.word);
              const hasDef = defStatus.get(entry.word);

              return (
                <div
                  key={entry.word}
                  style={{
                    position: "absolute",
                    top: virtualRow.start,
                    left: 0,
                    right: 0,
                    height: ROW_HEIGHT,
                  }}
                  className={cn(
                    "flex items-center gap-3 px-4 border-b last:border-b-0 hover:bg-muted/50 transition-colors",
                    isSelected && "bg-muted/30"
                  )}
                >
                  <Checkbox
                    checked={isSelected}
                    onCheckedChange={() => onToggleSelect(entry.word)}
                    aria-label={`Select ${entry.word}`}
                  />
                  <div className="flex flex-col gap-0.5 flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{entry.word}</span>
                      {!checkingDefs && hasDef === false && (
                        <Badge
                          variant="outline"
                          className="text-[10px] h-4 px-1 text-yellow-600 border-yellow-300"
                        >
                          <FileText className="size-2.5 mr-0.5" />
                          {t("wordbook.no_def")}
                        </Badge>
                      )}
                      {entryDue && (
                        <Badge variant="destructive" className="text-[10px] h-4 px-1">
                          {t("wordbook.due_today")}
                        </Badge>
                      )}
                      <span
                        className={cn(
                          "text-xs flex items-center gap-0.5",
                          entryDue ? "text-red-500" : "text-muted-foreground"
                        )}
                      >
                        <CalendarClock className="size-3" />
                        {dueText}
                      </span>
                    </div>
                    {entry.note && (
                      <p className="text-xs text-muted-foreground truncate">
                        {entry.note}
                      </p>
                    )}
                    {entry.tags.length > 0 && (
                      <div className="flex gap-1 flex-wrap">
                        {entry.tags.map((tag) => (
                          <Badge key={tag} variant="outline" className="text-xs h-4 px-1">
                            {tag}
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8"
                      onClick={() => onEdit(entry.word)}
                    >
                      <Pencil className="size-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-8 text-destructive"
                      onClick={() => onDelete(entry.word)}
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
