import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { WordDefinition } from "@/shared/types/dictionary";

type Props = {
  definition: WordDefinition;
};

export function DefinitionFlipCard({ definition }: Props) {
  const { t } = useTranslation();
  const [isFlipped, setIsFlipped] = useState(false);

  return (
    <div className="flex flex-col gap-2">
      <div
        className="cursor-pointer select-none"
        style={{ perspective: "1200px" }}
        onClick={() => setIsFlipped((f) => !f)}
      >
        <div
          style={{
            display: "grid",
            gridTemplateAreas: '"card"',
            transformStyle: "preserve-3d",
            transition: "transform 0.52s cubic-bezier(0.4, 0.2, 0.2, 1)",
            transform: isFlipped ? "rotateY(180deg)" : "rotateY(0deg)",
          }}
        >
          {/* Front — English (purple) */}
          <div
            className="glass-card-en rounded-2xl p-5"
            style={{
              gridArea: "card",
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
            }}
          >
            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-violet-500/80 dark:text-violet-300/70">
                EN
              </span>
              {definition.definitions.map((item, i) => (
                <div key={i} className="flex items-baseline gap-2 flex-wrap">
                  <Badge
                    variant="outline"
                    className="text-[10px] uppercase shrink-0 border-violet-300/60 text-violet-600 dark:border-violet-500/40 dark:text-violet-300"
                  >
                    {item.pos}
                  </Badge>
                  <span className="text-sm font-medium leading-snug text-foreground">
                    {item.explanation_en}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Back — Chinese (emerald) */}
          <div
            className="glass-card-cn rounded-2xl p-5"
            style={{
              gridArea: "card",
              backfaceVisibility: "hidden",
              WebkitBackfaceVisibility: "hidden",
              transform: "rotateY(180deg)",
            }}
          >
            <div className="flex flex-col gap-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-emerald-600/80 dark:text-emerald-300/70">
                中文
              </span>
              {definition.definitions.map((item, i) => (
                <div key={i} className="flex items-baseline gap-2 flex-wrap">
                  <Badge
                    variant="outline"
                    className="text-[10px] uppercase shrink-0 border-emerald-400/60 text-emerald-700 dark:border-emerald-500/40 dark:text-emerald-300"
                  >
                    {item.pos}
                  </Badge>
                  <span className="text-sm font-medium leading-snug text-foreground">
                    {item.explanation_cn}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-muted-foreground select-none">
        {isFlipped ? t("main.flip_card.hint_en") : t("main.flip_card.hint_cn")}
      </p>
    </div>
  );
}
