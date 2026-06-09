import { useState } from "react";
import { useAtom, useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Lightbulb, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { mnemonicsAtom } from "@/shared/state/mnemonics";
import { settingsAtom } from "@/shared/state/settings";
import { generateMnemonic } from "@/shared/services/llm-service";
import { hasLlmCredentials } from "@/shared/services/llm-service";
import { WordDefinition } from "@/shared/types/dictionary";

type Props = {
  definition: WordDefinition;
};

export function MnemonicSection({ definition }: Props) {
  const { t, i18n } = useTranslation();
  const [mnemonics, setMnemonics] = useAtom(mnemonicsAtom);
  const settings = useAtomValue(settingsAtom);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const key = definition.word.toLowerCase().trim();
  const cached = mnemonics[key];
  const hasLlm = hasLlmCredentials(settings.llm);
  const lang = i18n.language?.startsWith("zh") ? "zh" : "en";

  const generate = async (force = false) => {
    if (!hasLlm) return;
    if (cached && !force) return;
    setLoading(true);
    setError(null);
    try {
      const tip = await generateMnemonic(
        definition.word,
        definition.concise_definition,
        settings.llm,
        lang
      );
      setMnemonics((prev) => ({ ...prev, [key]: tip }));
    } catch (e) {
      setError(e instanceof Error ? e.message : t("main.mnemonic.error"));
    } finally {
      setLoading(false);
    }
  };

  if (!hasLlm) return null;

  return (
    <div className="glass-card-mnemonic rounded-2xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-300">
          <Lightbulb className="h-4 w-4" />
          <span>{t("main.mnemonic.title")}</span>
        </div>
        {cached && !loading && (
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 text-muted-foreground hover:text-emerald-600"
            onClick={() => generate(true)}
            title={t("main.mnemonic.regenerate")}
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>

      {loading && (
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{t("main.mnemonic.generating")}</span>
        </div>
      )}

      {!loading && error && (
        <p className="text-sm text-destructive">{error}</p>
      )}

      {!loading && !error && cached && (
        <p className="text-sm leading-relaxed text-foreground/90">{cached}</p>
      )}

      {!loading && !error && !cached && (
        <Button
          variant="outline"
          size="sm"
          className="self-start border-emerald-300/60 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-700/50 dark:text-emerald-300 dark:hover:bg-emerald-950/30"
          onClick={() => generate(false)}
        >
          {t("main.mnemonic.generate")}
        </Button>
      )}
    </div>
  );
}
