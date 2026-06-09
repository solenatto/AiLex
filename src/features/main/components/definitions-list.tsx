import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { WordDefinition } from "@/shared/types/dictionary";
import { settingsAtom } from "@/shared/state/settings";

type DefinitionsListProps = {
  definition: WordDefinition;
};

export function DefinitionsList({ definition }: DefinitionsListProps) {
  const { t } = useTranslation();
  const settings = useAtomValue(settingsAtom);
  const isEn = settings.dictionary?.definitionLanguage === "en";

  return (
    <div className="grid gap-4">
      {definition.definitions.map((item, index) => (
        <Card key={`${definition.word}-definition-${index}`}>
          <CardHeader className="gap-2">
            <div className="flex items-center gap-3">
              <Badge variant="outline" className="font-medium uppercase">
                {item.pos}
              </Badge>
              <CardTitle className="text-xl font-semibold">
                {isEn ? item.explanation_en : item.explanation_cn}
              </CardTitle>
            </div>
            <CardDescription className="text-sm leading-relaxed">
              {isEn ? item.explanation_cn : item.explanation_en}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="rounded-lg border border-border bg-muted/50 p-4">
              <p className="font-medium text-foreground">
                {isEn
                  ? t("main.definitions.example_label_en")
                  : t("main.definitions.example_label_zh")}
                {isEn ? item.example_en : item.example_cn}
              </p>
              <p className="text-muted-foreground">
                {isEn
                  ? t("main.definitions.example_label_zh")
                  : t("main.definitions.example_label_en")}
                {isEn ? item.example_cn : item.example_en}
              </p>
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
