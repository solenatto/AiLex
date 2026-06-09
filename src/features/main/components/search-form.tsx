import {
  FormEvent,
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from "react";
import { useTranslation } from "react-i18next";
import { useAtomValue } from "jotai";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { settingsAtom } from "@/shared/state/settings";
import { suggestDictionary } from "@/shared/services/dictionary-service";
import { useDebounce } from "@/shared/hooks/use-debounce";

type SearchFormProps = {
  onSearch: (word: string) => void;
  isSearching: boolean;
  initialValue?: string;
};

export interface SearchFormRef {
  focusInput: () => void;
}

export const SearchForm = forwardRef<SearchFormRef, SearchFormProps>(
  ({ onSearch, isSearching, initialValue = "" }, ref) => {
    const { t } = useTranslation();
    const settings = useAtomValue(settingsAtom);
    const [value, setValue] = useState(initialValue);
    const [suggestions, setSuggestions] = useState<string[]>([]);
    const [selectedIndex, setSelectedIndex] = useState(-1);
    const [showSuggestions, setShowSuggestions] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const suppressNextSuggest = useRef(false);

    const debouncedValue = useDebounce(value, 120);

    // Fetch suggestions whenever the debounced value changes
    useEffect(() => {
      if (suppressNextSuggest.current) {
        suppressNextSuggest.current = false;
        return;
      }
      if (debouncedValue.trim().length < 2) {
        setSuggestions([]);
        return;
      }
      suggestDictionary(debouncedValue, settings.dictionary.cachePath).then(
        (words) => {
          setSuggestions(words);
          setSelectedIndex(-1);
          setShowSuggestions(words.length > 0);
        }
      );
    }, [debouncedValue, settings.dictionary.cachePath]);

    useEffect(() => {
      setValue(initialValue);
    }, [initialValue]);

    useImperativeHandle(ref, () => ({
      focusInput: () => inputRef.current?.focus(),
    }));

    // Close dropdown when clicking outside
    useEffect(() => {
      const handleClickOutside = (e: MouseEvent) => {
        if (
          containerRef.current &&
          !containerRef.current.contains(e.target as Node)
        ) {
          setShowSuggestions(false);
        }
      };
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }, []);

    const commit = useCallback(
      (word: string) => {
        suppressNextSuggest.current = true;
        setValue(word);
        setSuggestions([]);
        setShowSuggestions(false);
        setSelectedIndex(-1);
        onSearch(word);
      },
      [onSearch]
    );

    const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const word =
        selectedIndex >= 0 && suggestions[selectedIndex]
          ? suggestions[selectedIndex]
          : value;
      if (word.trim()) commit(word.trim());
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (!showSuggestions || suggestions.length === 0) return;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(i + 1, suggestions.length - 1));
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(i - 1, -1));
      } else if (e.key === "Escape") {
        setShowSuggestions(false);
        setSelectedIndex(-1);
      }
    };

    return (
      <div ref={containerRef} className="relative w-full max-w-2xl">
        <form
          onSubmit={handleSubmit}
          className={cn(
            "bg-card border-input flex w-full items-center gap-2 rounded-lg border p-2 shadow-sm transition-shadow",
            showSuggestions && suggestions.length > 0 && "rounded-b-none shadow-md"
          )}
        >
          <Search className="text-muted-foreground size-4 shrink-0" />
          <Input
            ref={inputRef}
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              if (e.target.value.trim().length >= 2) setShowSuggestions(true);
              else setShowSuggestions(false);
            }}
            onKeyDown={handleKeyDown}
            onFocus={() => {
              if (suggestions.length > 0) setShowSuggestions(true);
            }}
            placeholder={t("main.search.placeholder")}
            className="border-none text-base shadow-none focus-visible:ring-0"
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
          />
          <Button type="submit" disabled={isSearching}>
            {isSearching ? t("main.search.searching") : t("main.search.button")}
          </Button>
        </form>

        {/* Suggestions dropdown */}
        {showSuggestions && suggestions.length > 0 && (
          <div className="absolute left-0 right-0 z-50 rounded-b-lg border border-t-0 border-input bg-card shadow-md overflow-hidden">
            {suggestions.map((word, i) => (
              <button
                key={word}
                type="button"
                className={cn(
                  "w-full px-4 py-2 text-left text-sm transition-colors hover:bg-muted/60 flex items-center gap-2",
                  i === selectedIndex && "bg-muted"
                )}
                onMouseDown={(e) => {
                  // mousedown fires before blur, so we commit before the input loses focus
                  e.preventDefault();
                  commit(word);
                }}
              >
                <Search className="size-3 text-muted-foreground shrink-0" />
                {word}
              </button>
            ))}
          </div>
        )}
      </div>
    );
  }
);
