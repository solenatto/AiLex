import { useState, useRef } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Sparkles, X, Brain, Layers } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { wordbookEntriesAtom } from "@/shared/state/wordbook";
import { mnemonicsAtom } from "@/shared/state/mnemonics";
import { wordRootsAtom } from "@/shared/state/wordroots";
import { settingsAtom } from "@/shared/state/settings";
import { generateMnemonic, generateWordRoots } from "@/shared/services/llm-service";
import { queryDictionary } from "@/shared/services/dictionary-service";

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
};

type Scope = "all" | "missing";
type Feature = "mnemonic" | "roots";

type JobState = {
  running: boolean;
  current: number;
  total: number;
  succeeded: number;
  failed: number;
  currentWord: string;
  log: string[];
};

const IDLE: JobState = {
  running: false,
  current: 0,
  total: 0,
  succeeded: 0,
  failed: 0,
  currentWord: "",
  log: [],
};

export function AiEnrichPanel({ open, onOpenChange }: Props) {
  const { t, i18n } = useTranslation();
  const entries = useAtomValue(wordbookEntriesAtom);
  const settings = useAtomValue(settingsAtom);
  const [mnemonics, setMnemonics] = useAtom(mnemonicsAtom);
  const [wordRoots, setWordRoots] = useAtom(wordRootsAtom);

  const [features, setFeatures] = useState<Set<Feature>>(new Set(["mnemonic", "roots"]));
  const [scope, setScope] = useState<Scope>("missing");
  const [job, setJob] = useState<JobState>(IDLE);
  const abortRef = useRef(false);

  const lang = i18n.language?.startsWith("zh") ? "zh" : "en";
  const cachePath = settings.dictionary.cachePath;

  const toggleFeature = (f: Feature) =>
    setFeatures((prev) => {
      const next = new Set(prev);
      next.has(f) ? next.delete(f) : next.add(f);
      return next;
    });

  const wordsToProcess = entries
    .map((e) => e.word)
    .filter((w) => {
      if (scope === "all") return true;
      const key = w.toLowerCase().trim();
      const needsMnemonic = features.has("mnemonic") && !mnemonics[key];
      const needsRoots = features.has("roots") && !wordRoots[key];
      return needsMnemonic || needsRoots;
    });

  const handleStart = async () => {
    if (features.size === 0 || wordsToProcess.length === 0) return;
    abortRef.current = false;

    setJob({ ...IDLE, running: true, total: wordsToProcess.length, log: [] });

    let succeeded = 0;
    let failed = 0;

    for (let i = 0; i < wordsToProcess.length; i++) {
      if (abortRef.current) break;
      const word = wordsToProcess[i];
      const key = word.toLowerCase().trim();

      setJob((prev) => ({ ...prev, current: i + 1, currentWord: word }));

      // Fetch meaning for context
      let meaning = "";
      try {
        if (cachePath) {
          const def = await queryDictionary(word, cachePath);
          meaning = def.concise_definition || def.definitions[0]?.explanation_cn || "";
        }
      } catch {
        // continue without meaning
      }

      // Generate selected features
      const tasks: Promise<void>[] = [];

      if (features.has("mnemonic") && (scope === "all" || !mnemonics[key])) {
        tasks.push(
          generateMnemonic(word, meaning, settings.llm, lang)
            .then((tip) => setMnemonics((prev) => ({ ...prev, [key]: tip })))
            .catch(() => {})
        );
      }

      if (features.has("roots") && (scope === "all" || !wordRoots[key])) {
        tasks.push(
          generateWordRoots(word, meaning, settings.llm, lang)
            .then((roots) => setWordRoots((prev) => ({ ...prev, [key]: roots })))
            .catch(() => {})
        );
      }

      try {
        await Promise.all(tasks);
        succeeded++;
        setJob((prev) => ({
          ...prev,
          succeeded,
          log: [`✓ ${word}`, ...prev.log].slice(0, 40),
        }));
      } catch {
        failed++;
        setJob((prev) => ({
          ...prev,
          failed,
          log: [`✗ ${word}`, ...prev.log].slice(0, 40),
        }));
      }

      // Throttle slightly to avoid rate limits
      if (i < wordsToProcess.length - 1) {
        await new Promise((r) => setTimeout(r, 200));
      }
    }

    setJob((prev) => ({ ...prev, running: false }));
  };

  const handleStop = () => {
    abortRef.current = true;
  };

  const progress =
    job.total > 0 ? Math.round((job.current / job.total) * 100) : 0;

  const isDone = !job.running && job.total > 0;

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col gap-0 p-0">
        <SheetHeader className="px-6 pt-6 pb-4 border-b">
          <SheetTitle className="flex items-center gap-2">
            <Sparkles className="size-4 text-primary" />
            {t("wordbook.ai_enrich.title")}
          </SheetTitle>
        </SheetHeader>

        <div className="flex flex-col gap-6 px-6 py-5 flex-1 overflow-auto">
          {/* Feature selection */}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("wordbook.ai_enrich.features")}
            </p>
            <button
              onClick={() => toggleFeature("mnemonic")}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                features.has("mnemonic")
                  ? "border-primary bg-primary/8 text-foreground"
                  : "border-border text-muted-foreground hover:border-primary/40"
              }`}
            >
              <Brain className="size-4 shrink-0" />
              <div>
                <p className="text-sm font-medium">{t("wordbook.ai_enrich.mnemonic")}</p>
                <p className="text-xs text-muted-foreground">{t("wordbook.ai_enrich.mnemonic_desc")}</p>
              </div>
              {features.has("mnemonic") && (
                <span className="ml-auto text-primary text-xs font-medium">✓</span>
              )}
            </button>

            <button
              onClick={() => toggleFeature("roots")}
              className={`flex items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors ${
                features.has("roots")
                  ? "border-primary bg-primary/8 text-foreground"
                  : "border-border text-muted-foreground hover:border-primary/40"
              }`}
            >
              <Layers className="size-4 shrink-0" />
              <div>
                <p className="text-sm font-medium">{t("wordbook.ai_enrich.roots")}</p>
                <p className="text-xs text-muted-foreground">{t("wordbook.ai_enrich.roots_desc")}</p>
              </div>
              {features.has("roots") && (
                <span className="ml-auto text-primary text-xs font-medium">✓</span>
              )}
            </button>
          </div>

          {/* Scope */}
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t("wordbook.ai_enrich.scope")}
            </p>
            <div className="flex gap-2">
              {(["missing", "all"] as Scope[]).map((s) => (
                <button
                  key={s}
                  onClick={() => setScope(s)}
                  className={`flex-1 rounded-lg border px-3 py-2 text-sm transition-colors ${
                    scope === s
                      ? "border-primary bg-primary/8 text-foreground font-medium"
                      : "border-border text-muted-foreground hover:border-primary/40"
                  }`}
                >
                  {t(`wordbook.ai_enrich.scope_${s}`)}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">
              {t("wordbook.ai_enrich.words_count", { count: wordsToProcess.length })}
            </p>
          </div>

          {/* Progress */}
          {(job.running || isDone) && (
            <div className="flex flex-col gap-3">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {job.running
                    ? t("wordbook.ai_enrich.processing", { word: job.currentWord })
                    : t("wordbook.ai_enrich.done", { succeeded: job.succeeded, failed: job.failed })}
                </span>
                <span>{job.current} / {job.total}</span>
              </div>
              <Progress value={progress} className="h-1.5" />

              {/* Log */}
              {job.log.length > 0 && (
                <div className="rounded-lg bg-muted/50 p-3 max-h-40 overflow-auto flex flex-col gap-0.5">
                  {job.log.map((line, i) => (
                    <p key={i} className={`text-xs font-mono ${line.startsWith("✓") ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                      {line}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="px-6 py-4 border-t flex gap-2">
          {job.running ? (
            <Button variant="outline" className="flex-1" onClick={handleStop}>
              <X className="mr-2 size-4" />
              {t("wordbook.ai_enrich.stop")}
            </Button>
          ) : (
            <Button
              className="flex-1"
              onClick={handleStart}
              disabled={features.size === 0 || wordsToProcess.length === 0}
            >
              <Sparkles className="mr-2 size-4" />
              {isDone
                ? t("wordbook.ai_enrich.run_again")
                : t("wordbook.ai_enrich.start", { count: wordsToProcess.length })}
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
