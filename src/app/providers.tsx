import { ThemeProvider as NextThemeProvider } from "next-themes";
import { type PropsWithChildren } from "react";
import { Provider as JotaiProvider } from "jotai";
import { Toaster } from "@/components/ui/sonner";
import { AppearanceSync } from "@/app/appearance-sync";
import { AudioSync } from "@/app/audio-sync";
import { DictionaryCacheSync } from "@/app/dictionary-cache-sync";
import { SystemSync } from "@/app/system-sync";
import { WordbookMigrationSync } from "@/app/wordbook-migration-sync";
export function AppProviders({ children }: PropsWithChildren) {
  return (
    <JotaiProvider>
      <NextThemeProvider
        attribute="class"
        defaultTheme="system"
        enableSystem
        themes={["light", "dark", "black"]}
        storageKey="ailex-theme"
      >
        <AppearanceSync />
        <AudioSync />
        <DictionaryCacheSync />
        <SystemSync />
        <WordbookMigrationSync />
        {children}
        <Toaster position="bottom-center" />
      </NextThemeProvider>
    </JotaiProvider>
  );
}
