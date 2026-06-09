import { useTranslation } from "react-i18next";
import {
  Search,
  Trash2,
  Filter,
  CheckSquare,
  Square,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { MASTERY_LABELS, MasteryLevel } from "@/shared/types/wordbook";
import { WordbookFilter } from "@/shared/types/wordbook";

interface WordbookToolbarProps {
  filter: WordbookFilter;
  allTags: string[];
  selectedCount: number;
  totalFilteredCount: number;
  searchInput: string;
  onSearchInputChange: (value: string) => void;
  onFilterChange: (filter: WordbookFilter) => void;
  onSelectAll: () => void;
  onClearSelection: () => void;
  onDeleteSelected: () => void;
}

export function WordbookToolbar({
  filter,
  allTags,
  selectedCount,
  totalFilteredCount,
  searchInput,
  onSearchInputChange,
  onFilterChange,
  onSelectAll,
  onClearSelection,
  onDeleteSelected,
}: WordbookToolbarProps) {
  const { t } = useTranslation();

  const hasActiveFilter = filter.tag || filter.search || filter.mastery !== null;
  const isAllSelected = totalFilteredCount > 0 && selectedCount === totalFilteredCount;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {selectedCount > 0 ? (
          <div className="flex items-center gap-2 flex-1">
            <Button variant="outline" size="sm" onClick={onSelectAll}>
              {isAllSelected
                ? <CheckSquare className="mr-1 size-4" />
                : <Square className="mr-1 size-4" />}
              {t("wordbook.select_all")}
            </Button>
            <span className="text-sm text-muted-foreground">
              {t("wordbook.selected_count", { count: selectedCount })}
            </span>
            <Button
              variant="destructive"
              size="sm"
              onClick={onDeleteSelected}
            >
              <Trash2 className="mr-1 size-4" />
              {t("wordbook.delete_selected")}
            </Button>
            <Button variant="ghost" size="sm" onClick={onClearSelection}>
              <X className="mr-1 size-4" />
              {t("common.cancel")}
            </Button>
          </div>
        ) : (
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
            <Input
              placeholder={t("wordbook.search_placeholder")}
              className="pl-8"
              value={searchInput}
              onChange={(e) => onSearchInputChange(e.target.value)}
            />
          </div>
        )}

        <Select
          value={filter.mastery?.toString() ?? "all"}
          onValueChange={(v) =>
            onFilterChange({
              ...filter,
              mastery: v === "all" ? null : (Number(v) as MasteryLevel),
            })
          }
        >
          <SelectTrigger className="w-[140px]">
            <Filter className="mr-2 size-4" />
            <SelectValue placeholder={t("wordbook.mastery_filter")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{t("wordbook.all_levels")}</SelectItem>
            {[0, 1, 2, 3, 4].map((level) => (
              <SelectItem key={level} value={String(level)}>
                {MASTERY_LABELS[level as MasteryLevel]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {hasActiveFilter && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() =>
              onFilterChange({ tag: null, search: "", mastery: null })
            }
          >
            {t("wordbook.clear_filters")}
          </Button>
        )}
      </div>

      {allTags.length > 0 && selectedCount === 0 && (
        <div className="flex flex-wrap gap-1">
          {allTags.map((tag) => (
            <Badge
              key={tag}
              variant={filter.tag === tag ? "default" : "secondary"}
              className="cursor-pointer"
              onClick={() =>
                onFilterChange({
                  ...filter,
                  tag: filter.tag === tag ? null : tag,
                })
              }
            >
              {tag}
            </Badge>
          ))}
        </div>
      )}
    </div>
  );
}
