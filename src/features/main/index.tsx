import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useDictionarySearch } from "@/features/main/hooks/use-dictionary-search";
import { ComparisonList } from "@/features/main/components/comparison-list";
import { DefinitionFlipCard } from "@/features/main/components/definition-flip-card";
import { SearchForm } from "@/features/main/components/search-form";
import { WordSummaryCard } from "@/features/main/components/word-summary";

export function MainPage() {
  const { t } = useTranslation();
  const { isSearching, isGeneratingFromLlm, generatingModel, result, search } = useDictionarySearch();
  const searchFormRef = useRef<{ focusInput: () => void }>(null);

  useEffect(() => {
    const handleFocusSearch = () => searchFormRef.current?.focusInput();
    window.addEventListener("focus-search-input", handleFocusSearch);
    return () => window.removeEventListener("focus-search-input", handleFocusSearch);
  }, []);

  return (
    <div className="flex flex-1 flex-col gap-8">
      <div className="flex flex-col items-center gap-4">
        <SearchForm
          ref={searchFormRef}
          onSearch={search}
          isSearching={isSearching}
          initialValue={result?.word}
        />
        {!result && !isGeneratingFromLlm && (
          <p className="text-muted-foreground text-sm">{t("main.empty_state")}</p>
        )}
      </div>

      {isGeneratingFromLlm && (
        <div className="flex flex-col items-center justify-center gap-4 py-12">
          <div className="h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-muted-foreground text-sm">
            {t("main.llm.generating_status", { model: generatingModel })}
          </p>
        </div>
      )}

      {result && !isGeneratingFromLlm && (
        <div className="flex flex-col gap-5">
          <WordSummaryCard definition={result} />
          <DefinitionFlipCard definition={result} />
          <ComparisonList definition={result} />
        </div>
      )}
    </div>
  );
}
