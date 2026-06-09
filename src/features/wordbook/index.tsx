import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import { GraduationCap, Import, Flame, Sparkles, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import {
  wordbookEntriesAtom,
  wordbookFilterAtom,
  filteredEntriesAtom,
  allTagsAtom,
  removeWordbookEntryAtom,
  removeWordbookEntriesAtom,
  dueCountAtom,
  streakAtom,
} from "@/shared/state/wordbook";
import { queryDictionary, writeDictionaryEntry } from "@/shared/services/dictionary-service";
import { generateDefinitionFromLlm, hasLlmCredentials } from "@/shared/services/llm-service";
import { settingsAtom } from "@/shared/state/settings";
import { useDebounce } from "@/shared/hooks/use-debounce";
import { ImportDialog } from "./components/import-dialog";
import { EntryEditDialog } from "./components/entry-edit-dialog";
import { GenerateDefsDialog } from "./components/generate-defs-dialog";
import { WordbookToolbar } from "./components/wordbook-toolbar";
import { WordbookEntryList } from "./components/wordbook-entry-list";
import { AiEnrichPanel } from "./components/ai-enrich-panel";

function formatDueDate(
  isoDate: string,
  t: (key: string, opts?: Record<string, unknown>) => string,
  language: string,
): string {
  const due = new Date(isoDate);
  const now = new Date();
  due.setHours(0, 0, 0, 0);
  now.setHours(0, 0, 0, 0);
  const diffDays = Math.ceil((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return t("wordbook.due_date.today");
  if (diffDays === 1) return t("wordbook.due_date.tomorrow");
  if (diffDays <= 7) return t("wordbook.due_date.days_later", { count: diffDays });
  return due.toLocaleDateString(language === "zh" ? "zh-CN" : "en-US", {
    month: "short",
    day: "numeric",
  });
}

export function WordbookPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [entries] = useAtom(wordbookEntriesAtom);
  const [filter, setFilter] = useAtom(wordbookFilterAtom);
  const filteredEntries = useAtomValue(filteredEntriesAtom);
  const allTags = useAtomValue(allTagsAtom);
  const dueCount = useAtomValue(dueCountAtom);
  const streak = useAtomValue(streakAtom);
  const [, removeEntry] = useAtom(removeWordbookEntryAtom);
  const [, removeEntries] = useAtom(removeWordbookEntriesAtom);
  const settings = useAtomValue(settingsAtom);

  const cachePath = settings.dictionary.cachePath;
  const llmReady = hasLlmCredentials(settings.llm);

  const [importOpen, setImportOpen] = useState(false);
  const [aiEnrichOpen, setAiEnrichOpen] = useState(false);
  const [editWord, setEditWord] = useState<string | null>(null);
  const [selectedWords, setSelectedWords] = useState<Set<string>>(new Set());
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);

  // Controlled search input — debounced before writing to filter atom
  const [searchInput, setSearchInput] = useState(filter.search);
  const debouncedSearch = useDebounce(searchInput, 150);
  useEffect(() => {
    setFilter((prev) => ({ ...prev, search: debouncedSearch }));
  }, [debouncedSearch, setFilter]);

  // Definition status: word -> boolean (has local definition)
  const [defStatus, setDefStatus] = useState<Map<string, boolean>>(new Map());
  const [checkingDefs, setCheckingDefs] = useState(false);
  const checkedWordsRef = useRef<Set<string>>(new Set());
  const lastCachePathRef = useRef<string>("");

  // Bulk generate definitions
  const [generatingDefs, setGeneratingDefs] = useState(false);
  const [generateProgress, setGenerateProgress] = useState(0);
  const [generateTotal, setGenerateTotal] = useState(0);
  const [generateOpen, setGenerateOpen] = useState(false);

  // Incrementally check only words whose status is not yet known
  const checkDefinitions = useCallback(async () => {
    if (!cachePath) return;

    if (cachePath !== lastCachePathRef.current) {
      checkedWordsRef.current = new Set();
      lastCachePathRef.current = cachePath;
      setDefStatus(new Map());
    }

    const unchecked = entries.filter((e) => !checkedWordsRef.current.has(e.word));
    if (unchecked.length === 0) return;

    setCheckingDefs(true);
    const updates = new Map<string, boolean>();

    for (let i = 0; i < unchecked.length; i += 10) {
      const batch = unchecked.slice(i, i + 10);
      await Promise.all(
        batch.map(async (entry) => {
          try {
            await queryDictionary(entry.word, cachePath);
            updates.set(entry.word, true);
          } catch {
            updates.set(entry.word, false);
          }
          checkedWordsRef.current.add(entry.word);
        })
      );
    }

    setDefStatus((prev) => {
      const next = new Map(prev);
      for (const [word, has] of updates) next.set(word, has);
      return next;
    });
    setCheckingDefs(false);
  }, [cachePath, entries]);

  useEffect(() => {
    checkDefinitions();
  }, [checkDefinitions]);

  const wordsWithoutDef = entries
    .filter((e) => defStatus.get(e.word) === false)
    .map((e) => e.word);

  const handleGenerateDefs = async () => {
    if (!cachePath || !llmReady || wordsWithoutDef.length === 0) return;
    setGenerateOpen(true);
    setGeneratingDefs(true);
    setGenerateTotal(wordsWithoutDef.length);
    setGenerateProgress(0);

    let success = 0;
    let failed = 0;

    for (let i = 0; i < wordsWithoutDef.length; i++) {
      const word = wordsWithoutDef[i];
      try {
        const def = await generateDefinitionFromLlm(word, settings.llm);
        await writeDictionaryEntry(def, cachePath);
        setDefStatus((prev) => {
          const next = new Map(prev);
          next.set(word, true);
          return next;
        });
        success++;
      } catch {
        failed++;
      }
      setGenerateProgress(i + 1);
      if (i < wordsWithoutDef.length - 1) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }

    setGeneratingDefs(false);
    toast.success(t("wordbook.defs_generated", { success, failed }));
  };

  const toggleSelectAll = () => {
    if (selectedWords.size === filteredEntries.length) {
      setSelectedWords(new Set());
    } else {
      setSelectedWords(new Set(filteredEntries.map((e) => e.word)));
    }
  };

  const toggleSelect = (word: string) => {
    setSelectedWords((prev) => {
      const next = new Set(prev);
      next.has(word) ? next.delete(word) : next.add(word);
      return next;
    });
  };

  const handleBulkDelete = () => {
    const words = Array.from(selectedWords);
    removeEntries(words);
    setSelectedWords(new Set());
    setBulkDeleteOpen(false);
    toast.success(t("wordbook.bulk_deleted", { count: words.length }));
  };

  const handleSingleDelete = (word: string) => {
    removeEntry(word);
    setSelectedWords((prev) => {
      const next = new Set(prev);
      next.delete(word);
      return next;
    });
    toast.success(t("wordbook.entry_removed", { word }));
  };

  const formattedDueDate = useCallback(
    (isoDate: string) => formatDueDate(isoDate, t, i18n.language),
    [t, i18n.language]
  );

  return (
    <div className="flex flex-1 flex-col gap-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t("wordbook.title")}</h1>
          <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1">
            <span>{entries.length} {t("wordbook.total_entries")}</span>
            {streak > 0 && (
              <span className="flex items-center gap-1 text-orange-600">
                <Flame className="size-4" />
                {streak} {t("wordbook.streak_days")}
              </span>
            )}
            {wordsWithoutDef.length > 0 && (
              <span className="flex items-center gap-1 text-yellow-600">
                <FileText className="size-4" />
                {wordsWithoutDef.length} {t("wordbook.no_def_count")}
              </span>
            )}
          </div>
        </div>
        <div className="flex gap-2">
          {wordsWithoutDef.length > 0 && llmReady && (
            <Button
              variant="outline"
              onClick={handleGenerateDefs}
              disabled={generatingDefs}
            >
              <Sparkles className="mr-2 size-4" />
              {generatingDefs
                ? t("wordbook.generating_defs")
                : t("wordbook.supplement_defs")}
            </Button>
          )}
          {llmReady && entries.length > 0 && (
            <Button variant="outline" onClick={() => setAiEnrichOpen(true)}>
              <Sparkles className="mr-2 size-4" />
              AI
            </Button>
          )}
          <Button variant="outline" onClick={() => setImportOpen(true)}>
            <Import className="mr-2 size-4" />
            {t("wordbook.import")}
          </Button>
          <Button
            onClick={() => navigate("/wordbook/review")}
            className={cn(dueCount > 0 && "relative")}
          >
            <GraduationCap className="mr-2 size-4" />
            {t("wordbook.review")}
            {dueCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-red-500 text-[10px] font-bold text-white">
                {dueCount > 99 ? "99+" : dueCount}
              </span>
            )}
          </Button>
        </div>
      </div>

      <div className="flex flex-col gap-4">
        <WordbookToolbar
          filter={filter}
          allTags={allTags}
          selectedCount={selectedWords.size}
          totalFilteredCount={filteredEntries.length}
          searchInput={searchInput}
          onSearchInputChange={setSearchInput}
          onFilterChange={setFilter}
          onSelectAll={toggleSelectAll}
          onClearSelection={() => setSelectedWords(new Set())}
          onDeleteSelected={() => setBulkDeleteOpen(true)}
        />

        <WordbookEntryList
          entries={filteredEntries}
          selectedWords={selectedWords}
          defStatus={defStatus}
          checkingDefs={checkingDefs}
          formattedDueDate={formattedDueDate}
          onToggleSelect={toggleSelect}
          onEdit={setEditWord}
          onDelete={handleSingleDelete}
        />
      </div>

      <ImportDialog open={importOpen} onOpenChange={setImportOpen} />
      <AiEnrichPanel open={aiEnrichOpen} onOpenChange={setAiEnrichOpen} />
      <EntryEditDialog word={editWord} onClose={() => setEditWord(null)} />

      {/* Bulk delete confirmation */}
      <Dialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("wordbook.bulk_delete_title")}</DialogTitle>
            <DialogDescription>
              {t("wordbook.bulk_delete_desc", { count: selectedWords.size })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBulkDeleteOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="destructive" onClick={handleBulkDelete}>
              {t("common.delete")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <GenerateDefsDialog
        open={generateOpen}
        generating={generatingDefs}
        progress={generateProgress}
        total={generateTotal}
        onClose={() => setGenerateOpen(false)}
      />
    </div>
  );
}
