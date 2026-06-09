# Rui_Dic Learning Loop Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implement the approved B+C learning loop: English-first lookup summaries, explicit wordbook capture with context, review answer context, Helm-inspired palette, and stale Anki cleanup.

**Architecture:** Keep the existing React/Tauri shape. Add small frontend helpers for definition summaries, wordbook entry migration/creation, and import normalization; then wire those helpers into lookup, wordbook, review, and styling. Avoid changing Rust dictionary/TTS behavior in this pass.

**Tech Stack:** React 19, TypeScript, Jotai, Vite, Vitest + jsdom, Tailwind CSS v4/shadcn UI, Tauri 2.

---

## File Structure

- Create `vitest.config.ts` for unit/component tests.
- Modify `package.json` to add `test` script and Vitest dependencies.
- Create `src/shared/lib/definition-summary.ts` and `src/shared/lib/definition-summary.test.ts`.
- Modify `src/shared/types/wordbook.ts` to add context, snapshot, source types and helper constructors.
- Create `src/shared/types/wordbook.test.ts` for migration and entry creation behavior.
- Modify `src/shared/state/wordbook.ts` to use the new migration and creation helpers.
- Modify `src/shared/services/import-service.ts` and create `src/shared/services/import-service.test.ts`.
- Modify `src/features/main/hooks/use-dictionary-search.ts` to stop auto-adding successful lookups to wordbook.
- Modify `src/features/main/components/word-summary.tsx` to use English-first summary and a capture action area.
- Modify `src/features/main/components/add-to-wordbook-dialog.tsx` to capture tags, note, context, source, and definition snapshot.
- Modify `src/features/wordbook/components/entry-edit-dialog.tsx` to edit context.
- Modify `src/features/wordbook/review/index.tsx` to reveal snapshot/detail/context/note in order.
- Modify `src/App.css` to apply Helm-inspired palette tokens.
- Modify `src/shared/locales/en/translation.json` and `src/shared/locales/zh/translation.json`.
- Modify `README.md` to remove stale AnkiConnect instructions.

---

### Task 1: Test Harness and English-First Summary Helper

**Files:**
- Create: `vitest.config.ts`
- Create: `src/shared/lib/definition-summary.ts`
- Create: `src/shared/lib/definition-summary.test.ts`
- Modify: `package.json`

- [ ] **Step 1: Add test dependencies and script**

Run:

```bash
pnpm add -D vitest jsdom @testing-library/react @testing-library/user-event
```

Modify `package.json` scripts to include:

```json
{
  "scripts": {
    "dev": "vite",
    "build": "tsc && vite build",
    "preview": "vite preview",
    "tauri": "tauri",
    "test": "vitest run"
  }
}
```

- [ ] **Step 2: Add Vitest config**

Create `vitest.config.ts`:

```ts
import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: true,
  },
});
```

- [ ] **Step 3: Write failing tests for English-first summary**

Create `src/shared/lib/definition-summary.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { getShortDefinitionCn, getShortDefinitionEn } from "@/shared/lib/definition-summary";
import { WordDefinition } from "@/shared/types/dictionary";

const baseDefinition: WordDefinition = {
  word: "serendipity",
  pronunciation: ",seren'dipiti",
  concise_definition: "偶然发现珍宝的运气或才能",
  forms: {},
  definitions: [
    {
      pos: "noun",
      explanation_en: "the ability to find valuable or pleasant things by chance",
      explanation_cn: "偶然发现有价值事物的能力或好运",
      example_en: "A moment of serendipity led her to the archive.",
      example_cn: "一次偶然让她找到了那份档案。",
    },
  ],
  comparison: [],
};

describe("definition summary helpers", () => {
  it("prefers the first English explanation for the lookup header", () => {
    expect(getShortDefinitionEn(baseDefinition)).toBe(
      "the ability to find valuable or pleasant things by chance"
    );
  });

  it("falls back to the concise definition when English explanation is missing", () => {
    const definition = {
      ...baseDefinition,
      definitions: [{ ...baseDefinition.definitions[0], explanation_en: "" }],
      concise_definition: "a useful fallback",
    };

    expect(getShortDefinitionEn(definition)).toBe("a useful fallback");
  });

  it("returns the Chinese concise definition for Chinese confirmation", () => {
    expect(getShortDefinitionCn(baseDefinition)).toBe("偶然发现珍宝的运气或才能");
  });
});
```

- [ ] **Step 4: Run test and verify RED**

Run:

```bash
pnpm test src/shared/lib/definition-summary.test.ts
```

Expected: FAIL because `src/shared/lib/definition-summary.ts` does not exist.

- [ ] **Step 5: Implement summary helper**

Create `src/shared/lib/definition-summary.ts`:

```ts
import { WordDefinition } from "@/shared/types/dictionary";

function clean(value: string | undefined) {
  return (value ?? "").trim();
}

export function getShortDefinitionEn(definition: WordDefinition) {
  return (
    clean(definition.definitions[0]?.explanation_en) ||
    clean(definition.concise_definition) ||
    definition.word
  );
}

export function getShortDefinitionCn(definition: WordDefinition) {
  return clean(definition.concise_definition);
}
```

- [ ] **Step 6: Run test and verify GREEN**

Run:

```bash
pnpm test src/shared/lib/definition-summary.test.ts
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add package.json pnpm-lock.yaml vitest.config.ts src/shared/lib/definition-summary.ts src/shared/lib/definition-summary.test.ts
git commit -m "test: add definition summary helper"
```

---

### Task 2: Wordbook Types, Migration, and Entry Creation

**Files:**
- Modify: `src/shared/types/wordbook.ts`
- Create: `src/shared/types/wordbook.test.ts`
- Modify: `src/shared/state/wordbook.ts`

- [ ] **Step 1: Write failing tests for migration and entry creation**

Create `src/shared/types/wordbook.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import {
  createWordbookEntry,
  defaultSm2State,
  migrateWordbookEntry,
  WordbookEntry,
} from "@/shared/types/wordbook";

describe("wordbook entry model", () => {
  it("migrates legacy entries with context defaults and strips notebookId", () => {
    const legacy = {
      word: "salience",
      tags: ["reading"],
      note: "important in attention literature",
      mastery: 1,
      addedAt: "2026-06-01T00:00:00.000Z",
      reviewCount: 2,
      lastReviewedAt: null,
      notebookId: "old",
    };

    const migrated = migrateWordbookEntry(legacy);

    expect(migrated).toMatchObject({
      word: "salience",
      tags: ["reading"],
      note: "important in attention literature",
      contexts: [],
      source: "manual",
      definitionSnapshot: null,
      updatedAt: "2026-06-01T00:00:00.000Z",
    });
    expect("notebookId" in migrated).toBe(false);
    expect(migrated.sm2).toBeDefined();
  });

  it("creates entries with context, source, snapshot, and timestamps", () => {
    const entry = createWordbookEntry({
      word: "serendipity",
      tags: ["reading"],
      note: "archive article",
      contextText: "A moment of serendipity led her to the archive.",
      source: "lookup",
      definitionSnapshot: {
        pronunciation: ",seren'dipiti",
        shortDefinitionEn: "the ability to find valuable things by chance",
        shortDefinitionCn: "偶然发现有价值事物的能力",
        capturedAt: "2026-06-09T00:00:00.000Z",
      },
      now: "2026-06-09T12:00:00.000Z",
    });

    expect(entry.contexts).toEqual([
      {
        text: "A moment of serendipity led her to the archive.",
        createdAt: "2026-06-09T12:00:00.000Z",
      },
    ]);
    expect(entry.source).toBe("lookup");
    expect(entry.definitionSnapshot?.shortDefinitionEn).toContain("valuable");
    expect(entry.addedAt).toBe("2026-06-09T12:00:00.000Z");
    expect(entry.updatedAt).toBe("2026-06-09T12:00:00.000Z");
  });
});
```

- [ ] **Step 2: Run test and verify RED**

Run:

```bash
pnpm test src/shared/types/wordbook.test.ts
```

Expected: FAIL because `createWordbookEntry` and `migrateWordbookEntry` are not exported.

- [ ] **Step 3: Extend wordbook types and helpers**

Modify `src/shared/types/wordbook.ts` by adding:

```ts
export type WordbookContext = {
  text: string;
  sourceTitle?: string;
  sourceUrl?: string;
  createdAt: string;
};

export type DefinitionSnapshot = {
  pronunciation: string;
  shortDefinitionEn: string;
  shortDefinitionCn?: string;
  capturedAt: string;
};

export type WordbookSource =
  | "lookup"
  | "quick-query"
  | "import"
  | "manual"
  | "llm-generated";
```

Replace `WordbookEntry` with:

```ts
export type WordbookEntry = {
  word: string;
  tags: string[];
  note: string;
  contexts: WordbookContext[];
  source: WordbookSource;
  definitionSnapshot: DefinitionSnapshot | null;
  mastery: MasteryLevel;
  addedAt: string;
  updatedAt: string;
  reviewCount: number;
  lastReviewedAt: string | null;
  sm2: Sm2State;
};
```

Add helper types and functions:

```ts
type LegacyWordbookEntry = Partial<WordbookEntry> & {
  word: string;
  tags?: string[];
  note?: string;
  addedAt?: string;
  reviewCount?: number;
  lastReviewedAt?: string | null;
  mastery?: MasteryLevel;
  notebookId?: string;
};

export type CreateWordbookEntryInput = {
  word: string;
  tags?: string[];
  note?: string;
  contextText?: string;
  source?: WordbookSource;
  definitionSnapshot?: DefinitionSnapshot | null;
  now?: string;
};

export function migrateWordbookEntry(entry: LegacyWordbookEntry): WordbookEntry {
  const addedAt = entry.addedAt ?? new Date().toISOString();
  return {
    word: entry.word,
    tags: entry.tags ?? [],
    note: entry.note ?? "",
    contexts: entry.contexts ?? [],
    source: entry.source ?? "manual",
    definitionSnapshot: entry.definitionSnapshot ?? null,
    mastery: entry.mastery ?? 0,
    addedAt,
    updatedAt: entry.updatedAt ?? addedAt,
    reviewCount: entry.reviewCount ?? 0,
    lastReviewedAt: entry.lastReviewedAt ?? null,
    sm2: entry.sm2 ?? defaultSm2State(),
  };
}

export function createWordbookEntry(input: CreateWordbookEntryInput): WordbookEntry {
  const now = input.now ?? new Date().toISOString();
  const contextText = input.contextText?.trim();
  return {
    word: input.word.trim(),
    tags: input.tags ?? [],
    note: input.note?.trim() ?? "",
    contexts: contextText ? [{ text: contextText, createdAt: now }] : [],
    source: input.source ?? "manual",
    definitionSnapshot: input.definitionSnapshot ?? null,
    mastery: 0,
    addedAt: now,
    updatedAt: now,
    reviewCount: 0,
    lastReviewedAt: null,
    sm2: defaultSm2State(),
  };
}
```

- [ ] **Step 4: Update state atoms to use helpers**

Modify `src/shared/state/wordbook.ts`:

```ts
import {
  WordbookEntry,
  WordbookFilter,
  MasteryLevel,
  Sm2Quality,
  sm2Review,
  isDue,
  defaultSm2State,
  migrateWordbookEntry,
  createWordbookEntry,
  CreateWordbookEntryInput,
} from "@/shared/types/wordbook";
```

Remove the local `migrateEntry` function.

Update `migratedEntriesAtom`:

```ts
export const migratedEntriesAtom = atom<WordbookEntry[]>((get) => {
  const entries = get(wordbookEntriesAtom);
  const needsMigration = entries.some(
    (entry) =>
      !entry.sm2 ||
      !("contexts" in entry) ||
      !("source" in entry) ||
      !("updatedAt" in entry) ||
      "notebookId" in entry
  );
  return needsMigration ? entries.map((entry) => migrateWordbookEntry(entry)) : entries;
});
```

Update `addWordbookEntryAtom` payload and creation:

```ts
export const addWordbookEntryAtom = atom(
  null,
  (_get, set, payload: CreateWordbookEntryInput) => {
    const newEntry = createWordbookEntry(payload);
    set(wordbookEntriesAtom, (prev) => {
      const exists = prev.some((entry) => entry.word === newEntry.word);
      if (exists) return prev;
      return [newEntry, ...prev];
    });
  }
);
```

Update `updateWordbookEntryAtom` so it refreshes `updatedAt`:

```ts
export const updateWordbookEntryAtom = atom(
  null,
  (_get, set, payload: { word: string } & Partial<WordbookEntry>) => {
    set(wordbookEntriesAtom, (prev) =>
      prev.map((entry) =>
        entry.word === payload.word
          ? { ...entry, ...payload, updatedAt: new Date().toISOString() }
          : entry
      )
    );
  }
);
```

- [ ] **Step 5: Run tests and build**

Run:

```bash
pnpm test src/shared/types/wordbook.test.ts
pnpm run build
```

Expected: tests PASS and TypeScript build has no errors.

- [ ] **Step 6: Commit**

```bash
git add src/shared/types/wordbook.ts src/shared/types/wordbook.test.ts src/shared/state/wordbook.ts
git commit -m "feat: extend wordbook entry model"
```

---

### Task 3: Import Parser Supports Context and Snapshots

**Files:**
- Modify: `src/shared/services/import-service.ts`
- Create: `src/shared/services/import-service.test.ts`
- Modify: `src/shared/types/wordbook.ts`

- [ ] **Step 1: Write failing tests for row normalization**

Create `src/shared/services/import-service.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { normalizeImportObject } from "@/shared/services/import-service";

describe("normalizeImportObject", () => {
  it("accepts context and definition columns", () => {
    expect(
      normalizeImportObject({
        word: "serendipity",
        tags: "reading, thesis",
        note: "archive article",
        context: "A moment of serendipity led her to the archive.",
        definition_en: "the ability to find valuable things by chance",
        definition_cn: "偶然发现有价值事物的能力",
      })
    ).toEqual({
      word: "serendipity",
      tags: "reading, thesis",
      note: "archive article",
      context: "A moment of serendipity led her to the archive.",
      definitionEn: "the ability to find valuable things by chance",
      definitionCn: "偶然发现有价值事物的能力",
    });
  });

  it("returns null when no word column is present", () => {
    expect(normalizeImportObject({ tags: "reading" })).toBeNull();
  });
});
```

- [ ] **Step 2: Run test and verify RED**

Run:

```bash
pnpm test src/shared/services/import-service.test.ts
```

Expected: FAIL because `normalizeImportObject` is not exported.

- [ ] **Step 3: Extend import row type**

Modify `ImportRow` in `src/shared/types/wordbook.ts`:

```ts
export type ImportRow = {
  word: string;
  tags?: string;
  note?: string;
  context?: string;
  definitionEn?: string;
  definitionCn?: string;
};
```

- [ ] **Step 4: Implement normalization helper**

Modify `src/shared/services/import-service.ts`:

```ts
const CONTEXT_COLUMNS = ["context", "上下文", "原句", "语境"];
const DEFINITION_EN_COLUMNS = ["definition_en", "definition en", "english definition", "英英释义"];
const DEFINITION_CN_COLUMNS = ["definition_cn", "definition cn", "chinese definition", "中文释义"];

export function normalizeImportObject(obj: Record<string, string>): ImportRow | null {
  const word = getValue(obj, WORD_COLUMNS);
  if (!word) return null;

  return {
    word,
    tags: getValue(obj, TAGS_COLUMNS),
    note: getValue(obj, NOTE_COLUMNS),
    context: getValue(obj, CONTEXT_COLUMNS),
    definitionEn: getValue(obj, DEFINITION_EN_COLUMNS),
    definitionCn: getValue(obj, DEFINITION_CN_COLUMNS),
  };
}
```

Replace duplicate row construction in `parseExcelFile` and `parseCsvFile` with:

```ts
const normalized = normalizeImportObject(obj);
if (normalized) {
  rows.push(normalized);
}
```

- [ ] **Step 5: Run tests**

Run:

```bash
pnpm test src/shared/services/import-service.test.ts
pnpm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/shared/types/wordbook.ts src/shared/services/import-service.ts src/shared/services/import-service.test.ts
git commit -m "feat: import word contexts"
```

---

### Task 4: Wordbook Capture and Edit Dialogs

**Files:**
- Modify: `src/features/main/components/add-to-wordbook-dialog.tsx`
- Modify: `src/features/wordbook/components/entry-edit-dialog.tsx`
- Modify: `src/features/wordbook/index.tsx`
- Modify: `src/shared/locales/en/translation.json`
- Modify: `src/shared/locales/zh/translation.json`

- [ ] **Step 1: Update add dialog props**

Modify `AddToWordbookDialog` props:

```ts
import { DefinitionSnapshot } from "@/shared/types/wordbook";

export function AddToWordbookDialog({
  word,
  definitionSnapshot,
  open,
  onOpenChange,
}: {
  word: string;
  definitionSnapshot: DefinitionSnapshot | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
```

- [ ] **Step 2: Add context state and field**

Add state:

```ts
const [context, setContext] = useState("");
```

Add field before note:

```tsx
<div className="grid gap-2">
  <Label>{t("wordbook.context")}</Label>
  <Textarea
    placeholder={t("wordbook.context_placeholder")}
    value={context}
    onChange={(event) => setContext(event.target.value)}
    rows={3}
  />
</div>
```

- [ ] **Step 3: Save context and snapshot**

Replace `addEntry` call:

```ts
addEntry({
  word,
  tags: tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
  note: note.trim(),
  contextText: context.trim(),
  source: "lookup",
  definitionSnapshot,
});
```

Reset context after success:

```ts
setContext("");
```

- [ ] **Step 4: Update edit dialog to edit latest context**

In `EntryEditDialog`, add:

```ts
const [context, setContext] = useState("");
```

In the `useEffect`, add:

```ts
setContext(existingEntry.contexts[0]?.text ?? "");
```

In `handleSave`, compute contexts:

```ts
const trimmedContext = context.trim();
const contexts = trimmedContext
  ? [
      {
        text: trimmedContext,
        createdAt: existingEntry.contexts[0]?.createdAt ?? new Date().toISOString(),
      },
      ...existingEntry.contexts.slice(1),
    ]
  : existingEntry.contexts.slice(1);
```

Update the entry:

```ts
updateEntry({
  word,
  note: note.trim(),
  tags: tags.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean),
  contexts,
});
```

Add context field:

```tsx
<div className="grid gap-2">
  <Label htmlFor="edit-context">{t("wordbook.context")}</Label>
  <Textarea
    id="edit-context"
    placeholder={t("wordbook.context_placeholder")}
    value={context}
    onChange={(event) => setContext(event.target.value)}
    rows={3}
  />
</div>
```

- [ ] **Step 5: Add translation keys**

In English `wordbook`:

```json
"context": "Context",
"context_placeholder": "Paste the original sentence or reading context…",
"latest_context": "Latest context",
"edit_entry_desc": "Edit mastery, tags, context, and notes",
"already_in_wordbook": "This word is already in your wordbook"
```

In Chinese `wordbook`:

```json
"context": "上下文",
"context_placeholder": "粘贴原句或当时阅读语境…",
"latest_context": "最近上下文",
"edit_entry_desc": "编辑掌握度、标签、上下文和笔记",
"already_in_wordbook": "该单词已在单词本中"
```

- [ ] **Step 6: Run build**

Run:

```bash
pnpm run build
```

Expected: PASS.

- [ ] **Step 7: Commit**

```bash
git add src/features/main/components/add-to-wordbook-dialog.tsx src/features/wordbook/components/entry-edit-dialog.tsx src/shared/locales/en/translation.json src/shared/locales/zh/translation.json
git commit -m "feat: capture word context"
```

---

### Task 5: Lookup Page Uses Explicit Save and English-First Header

**Files:**
- Modify: `src/features/main/hooks/use-dictionary-search.ts`
- Modify: `src/features/main/components/word-summary.tsx`
- Modify: `src/shared/locales/en/translation.json`
- Modify: `src/shared/locales/zh/translation.json`

- [ ] **Step 1: Remove automatic wordbook insertion from lookup hook**

In `src/features/main/hooks/use-dictionary-search.ts`, remove:

```ts
import { addWordbookEntryAtom } from "@/shared/state/wordbook";
```

Remove:

```ts
const [, addEntry] = useAtom(addWordbookEntryAtom);
```

Remove both successful lookup auto-add calls:

```ts
addEntry({ word: normalized, tags: [], note: "" });
```

Remove `addEntry` from the dependency array.

- [ ] **Step 2: Update `WordSummaryCard` to use English-first summary**

Import helpers and wordbook state:

```ts
import { getShortDefinitionCn, getShortDefinitionEn } from "@/shared/lib/definition-summary";
import { wordbookEntriesAtom } from "@/shared/state/wordbook";
import { DefinitionSnapshot } from "@/shared/types/wordbook";
```

Add:

```ts
const entries = useAtomValue(wordbookEntriesAtom);
const existingEntry = entries.find((entry) => entry.word === definition.word);
const isSaved = Boolean(existingEntry);
const shortDefinitionEn = getShortDefinitionEn(definition);
const shortDefinitionCn = getShortDefinitionCn(definition);
const definitionSnapshot: DefinitionSnapshot = {
  pronunciation: definition.pronunciation,
  shortDefinitionEn,
  shortDefinitionCn,
  capturedAt: new Date().toISOString(),
};
```

Replace current `conciseDef` usage with `shortDefinitionEn`:

```tsx
<span>{shortDefinitionEn}</span>
```

- [ ] **Step 3: Update action button labels and saved state**

Change wordbook button title:

```ts
const wordbookAriaLabel = isSaved
  ? t("main.word_summary.edit_wordbook")
  : t("main.word_summary.add_to_wordbook");
```

Pass snapshot to dialog:

```tsx
<AddToWordbookDialog
  word={definition.word}
  definitionSnapshot={definitionSnapshot}
  open={wordbookDialogOpen}
  onOpenChange={setWordbookDialogOpen}
/>
```

If the current add dialog blocks existing entries, Task 4's edit dialog behavior should be reused or the add dialog should display the existing entry and save updates. Do not create duplicate entries.

- [ ] **Step 4: Add translation keys**

In English `main.word_summary`:

```json
"edit_wordbook": "Edit wordbook entry",
"saved": "Saved"
```

In Chinese `main.word_summary`:

```json
"edit_wordbook": "编辑单词本条目",
"saved": "已保存"
```

- [ ] **Step 5: Run tests and build**

Run:

```bash
pnpm test src/shared/lib/definition-summary.test.ts
pnpm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/features/main/hooks/use-dictionary-search.ts src/features/main/components/word-summary.tsx src/shared/locales/en/translation.json src/shared/locales/zh/translation.json
git commit -m "feat: make lookup capture explicit"
```

---

### Task 6: Review Reveal Shows Snapshot, Context, and Note

**Files:**
- Modify: `src/features/wordbook/review/index.tsx`
- Modify: `src/shared/locales/en/translation.json`
- Modify: `src/shared/locales/zh/translation.json`

- [ ] **Step 1: Extend review card type**

Update `ReviewCard`:

```ts
type ReviewCard = {
  word: string;
  definition: WordDefinition | null;
  note: string;
  context: string;
  snapshot: {
    pronunciation: string;
    shortDefinitionEn: string;
    shortDefinitionCn?: string;
  } | null;
  interval: number;
};
```

- [ ] **Step 2: Map due entries into cards with context and snapshot**

Replace session mapping with:

```ts
const session = dueEntries.map((entry) => ({
  word: entry.word,
  definition: null as WordDefinition | null,
  note: entry.note,
  context: entry.contexts[0]?.text ?? "",
  snapshot: entry.definitionSnapshot
    ? {
        pronunciation: entry.definitionSnapshot.pronunciation,
        shortDefinitionEn: entry.definitionSnapshot.shortDefinitionEn,
        shortDefinitionCn: entry.definitionSnapshot.shortDefinitionCn,
      }
    : null,
  interval: entry.sm2?.interval ?? 0,
}));
```

Apply the same mapping in `handleRestart`.

- [ ] **Step 3: Show phonetic from definition or snapshot**

Replace pronunciation render:

```tsx
{(currentCard.definition?.pronunciation || currentCard.snapshot?.pronunciation) && (
  <p className="text-xl text-muted-foreground">
    /{currentCard.definition?.pronunciation || currentCard.snapshot?.pronunciation}/
  </p>
)}
```

- [ ] **Step 4: Reveal English-first answer**

Inside answer content, compute:

```ts
const shortAnswerEn =
  currentCard.definition?.definitions[0]?.explanation_en ||
  currentCard.snapshot?.shortDefinitionEn ||
  currentCard.definition?.concise_definition ||
  "";
```

Render the top answer:

```tsx
{shortAnswerEn && (
  <p className="text-lg font-medium text-primary">
    {shortAnswerEn}
  </p>
)}
```

Keep bilingual detail list below it.

- [ ] **Step 5: Render context before note**

Add above the existing note block:

```tsx
{currentCard.context && (
  <div className="mt-3 pt-3 border-t border-dashed">
    <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">
      {t("review.your_context")}
    </p>
    <p className="text-sm">{currentCard.context}</p>
  </div>
)}
```

- [ ] **Step 6: Add translation keys**

English review:

```json
"your_context": "Your context"
```

Chinese review:

```json
"your_context": "你的上下文"
```

- [ ] **Step 7: Run build**

Run:

```bash
pnpm run build
```

Expected: PASS.

- [ ] **Step 8: Commit**

```bash
git add src/features/wordbook/review/index.tsx src/shared/locales/en/translation.json src/shared/locales/zh/translation.json
git commit -m "feat: show review context"
```

---

### Task 7: Helm-Inspired Palette

**Files:**
- Modify: `src/App.css`
- Modify: `src/shared/state/settings.ts`

- [ ] **Step 1: Update default accent**

Modify `src/shared/state/settings.ts`:

```ts
theme: {
  mode: "dark",
  accent: "orange",
},
```

- [ ] **Step 2: Add Helm token comments and dark palette**

In `src/App.css`, replace `.dark` core token values with:

```css
.dark {
  --background: #1b1a17;
  --foreground: #cdc9c1;
  --card: #242220;
  --card-foreground: #cdc9c1;
  --popover: #242220;
  --popover-foreground: #cdc9c1;
  --primary: #e28a67;
  --primary-foreground: #1b1a17;
  --secondary: #2e2c28;
  --secondary-foreground: #cdc9c1;
  --muted: #29271f;
  --muted-foreground: #9b9488;
  --accent: #29271f;
  --accent-foreground: #eae4d9;
  --destructive: #ef7676;
  --border: rgba(209, 206, 199, 0.07);
  --input: rgba(209, 206, 199, 0.1);
  --ring: #e28a67;
  --chart-1: #e28a67;
  --chart-2: #92aa9b;
  --chart-3: #89a8b7;
  --chart-4: #f0a17f;
  --chart-5: #9b9488;
  --sidebar: #201f1b;
  --sidebar-foreground: #cdc9c1;
  --sidebar-primary: #e28a67;
  --sidebar-primary-foreground: #1b1a17;
  --sidebar-accent: #29271f;
  --sidebar-accent-foreground: #eae4d9;
  --sidebar-border: rgba(209, 206, 199, 0.07);
  --sidebar-ring: #e28a67;
  --review-again: #f0a17f;
  --review-again-bg: rgba(226, 138, 103, 0.1);
  --review-again-border: rgba(226, 138, 103, 0.22);
  --review-hard: #e2b667;
  --review-hard-bg: rgba(226, 182, 103, 0.1);
  --review-hard-border: rgba(226, 182, 103, 0.22);
  --review-good: #92aa9b;
  --review-good-bg: rgba(146, 170, 155, 0.1);
  --review-good-border: rgba(146, 170, 155, 0.22);
}
```

- [ ] **Step 3: Keep light and black modes intact**

Do not remove `:root` or `.black`. This pass changes the default and dark palette, not every theme mode.

- [ ] **Step 4: Run build**

Run:

```bash
pnpm run build
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/App.css src/shared/state/settings.ts
git commit -m "style: apply helm palette"
```

---

### Task 8: Clean Stale Anki and Notebook Copy

**Files:**
- Modify: `README.md`
- Modify: `src/shared/locales/en/translation.json`
- Modify: `src/shared/locales/zh/translation.json`

- [ ] **Step 1: Remove Anki section from README**

Delete the section starting at:

```markdown
### 与 Anki 同步卡片（AnkiConnect）
```

through the paragraph ending:

```markdown
如果牌组尚未存在，应用会先调用 AnkiConnect 创建；写入失败时会在应用内弹出 toast，方便重新尝试。
```

- [ ] **Step 2: Replace stale notebook copy**

Remove unused locale keys under `wordbook` if no component references them:

```json
"notebooks"
"all_notebooks"
"new_notebook"
"new_notebook_desc"
"notebook_name"
"notebook_desc"
"delete_notebook"
"delete_notebook_desc"
"notebook_short"
```

Update duplicate wording:

English:

```json
"already_in_wordbook": "This word is already in your wordbook"
```

Chinese:

```json
"already_in_wordbook": "该单词已在单词本中"
```

- [ ] **Step 3: Verify no active Anki copy remains**

Run:

```bash
rg -n -i "anki|ankiconnect|deck|save to anki" README.md src package.json src-tauri
```

Expected: no output, except historical migration names if any remain in comments. If output points to user-visible copy, remove it.

- [ ] **Step 4: Run build**

Run:

```bash
pnpm run build
```

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add README.md src/shared/locales/en/translation.json src/shared/locales/zh/translation.json
git commit -m "docs: remove stale anki copy"
```

---

### Task 9: Final Verification

**Files:**
- No new files unless fixing issues discovered by verification.

- [ ] **Step 1: Run unit tests**

Run:

```bash
pnpm test
```

Expected: all tests PASS.

- [ ] **Step 2: Run production build**

Run:

```bash
pnpm run build
```

Expected: TypeScript and Vite build PASS.

- [ ] **Step 3: Run Rust tests**

Run:

```bash
cd src-tauri && cargo test
```

Expected: Rust tests PASS. If there are no tests, command should still compile test targets successfully.

- [ ] **Step 4: Manual app check**

Run:

```bash
pnpm tauri dev
```

Verify manually:

- Lookup header shows English definition after phonetic transcription.
- Successful lookup does not auto-add a review card.
- Save opens capture dialog and writes tags, note, context, source, and snapshot.
- Existing saved word does not duplicate.
- Review reveal shows English short answer, bilingual detail, context, then note.
- Dark theme uses Helm-inspired warm palette.

- [ ] **Step 5: Commit any verification fixes**

If verification required fixes, first inspect the exact file list:

```bash
git status --short
```

Then add only the files touched by the verification fix. For the expected fix scope in this plan, the add command should be one of these exact forms:

```bash
git add src/features/main/components/word-summary.tsx src/features/wordbook/review/index.tsx
git commit -m "fix: polish learning loop verification"
```

or:

```bash
git add src/App.css src/shared/locales/en/translation.json src/shared/locales/zh/translation.json
git commit -m "fix: polish learning loop verification"
```

If no fixes were needed, do not create an empty commit.
