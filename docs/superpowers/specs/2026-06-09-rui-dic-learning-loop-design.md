# Rui_Dic Learning Loop Design

## Goal

Build the first B+C optimization pass for Rui_Dic: make lookup actions feed a usable review loop, while keeping review as "word -> meaning" and applying Helm-inspired color tokens.

The product direction is not a publishing-ready release. This pass is for personal daily use: faster lookup, better capture, better review context, and a calmer visual palette.

## Current Context

Rui_Dic is a Tauri 2 + React + Rust desktop dictionary app. The current app already has:

- Offline ECDICT SQLite lookup.
- LLM fallback for missing entries.
- Fish Audio / system TTS playback.
- Wordbook entries with tags, notes, mastery, and SM-2 review state.
- A review page that uses "Again / Hard / Good" ratings.
- No active Anki runtime path in UI, route, settings type, service layer, package dependencies, or Tauri capabilities.

Remaining Anki residue is documentation and stale strings:

- `README.md` still describes AnkiConnect integration.
- locale files still contain notebook-oriented copy that is no longer represented by the current wordbook UI.
- `wordbook.ts` includes `notebookId` migration code. This is not an Anki feature; keep it for one pass to migrate old local data safely.

## Non-Goals

This pass will not:

- Add release signing, notarization, or installer hardening.
- Restore Anki or AnkiConnect.
- Add automatic system-wide context capture around selected text.
- Change review into cloze / fill-in-the-blank sentence testing.
- Copy Helm's three-column layout.
- Replace the offline dictionary source.
- Build a full learning analytics system.

## Design Principles

1. English-first semantics.
   The summary line after the phonetic transcription should be a short English definition, not a Chinese translation. Chinese stays available as confirmation and disambiguation in the detail area.

2. Lookup captures learning material.
   The lookup result page should let the user save the word, edit context, add tags, play audio, and ask AI for richer examples without navigating away.

3. Review stays simple.
   The review page remains "word -> meaning". Context and notes appear after reveal as memory support, not as the primary question.

4. Data model first, automation later.
   The wordbook entry should support context now. Automatic context capture can be added later without changing the core model again.

5. Helm-inspired palette only.
   Use Helm's deep warm colors, muted text, thin borders, and low-saturation orange accent. Do not copy the Helm layout.

## Lookup Page Design

The lookup result header should show:

- Word.
- Phonetic transcription.
- Short English definition.
- Compact action group.

Example:

```text
serendipity
/,serən'dipəti/ · the ability to find valuable or pleasant things by chance
```

The detail area should keep bilingual support but order it by semantic priority:

1. Part of speech.
2. English explanation.
3. Chinese explanation.
4. English example.
5. Chinese example.
6. Comparison or nuance notes when available.

The action group should include:

- Audio: reuse current TTS and audio cache logic.
- Save: create a wordbook entry when missing; show saved state when present.
- Context: open a lightweight editor for context, tags, and note.
- AI supplement: enrich a weak offline entry with examples, nuance, or a better English summary.

Save behavior:

- If the word is not in the wordbook, saving creates an entry with tags, note, optional context, source, and a definition snapshot.
- If the word is already in the wordbook, the action opens edit mode instead of creating a duplicate.
- Lookup should continue recording query history for statistics.
- Lookup should not automatically add the word to the wordbook. Wordbook insertion should be an explicit Save action, so the user can decide which lookups become review material.

## Wordbook Data Model

Extend `WordbookEntry` from its current shape:

```ts
type WordbookEntry = {
  word: string;
  tags: string[];
  note: string;
  mastery: MasteryLevel;
  addedAt: string;
  reviewCount: number;
  lastReviewedAt: string | null;
  sm2: Sm2State;
};
```

to this shape:

```ts
type WordbookContext = {
  text: string;
  sourceTitle?: string;
  sourceUrl?: string;
  createdAt: string;
};

type DefinitionSnapshot = {
  pronunciation: string;
  shortDefinitionEn: string;
  shortDefinitionCn?: string;
  capturedAt: string;
};

type WordbookSource = "lookup" | "quick-query" | "import" | "manual" | "llm-generated";

type WordbookEntry = {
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

Model rules:

- `contexts` is an array so future automatic capture can append new sightings.
- The UI should show the most recent context first.
- `note` remains the user's own memory aid, not the source sentence.
- `definitionSnapshot` lets review work even when the full dictionary lookup is slow or unavailable.
- Migration should fill missing fields:
  - `contexts: []`
  - `source: "manual"` for old entries
  - `definitionSnapshot: null`
  - `updatedAt: addedAt` when available, otherwise current time
  - existing `notebookId` should be stripped, as the current migration already does

Import support:

- Continue accepting `word`, `tags`, and `note`.
- Also accept optional `context`, `source`, `definition_en`, and `definition_cn` columns.
- Missing optional columns should not block import.

## Review Page Design

The review card front remains simple:

```text
serendipity
/,serən'dipəti/
```

Reveal order:

1. Short English definition.
2. Detailed bilingual definition, limited to the first one or two entries.
3. Latest context, if present.
4. User note, if present.
5. Rating buttons.

Rating remains:

- Again: maps to low SM-2 quality and returns the card later in the session.
- Hard: maps to middle-low SM-2 quality.
- Good: maps to successful SM-2 quality.

Review page edit affordances:

- Add or edit context from the answer side.
- Edit note from the answer side.
- Generate missing definition through LLM only when the user has configured LLM credentials.

Fallback behavior:

- Prefer `definitionSnapshot` for the short answer.
- Query local SQLite / JSON cache for full detail.
- If no full definition is available, show snapshot and allow LLM generation.

## Color System

Use Helm-inspired color tokens without copying Helm layout.

Recommended tokens:

```css
:root {
  --bg: #1b1a17;
  --bg-lift: #201f1b;
  --surface-0: #242220;
  --surface-1: #29271f;
  --surface-2: #2e2c28;
  --text: #cdc9c1;
  --text-strong: #eae4d9;
  --text-muted: #9b9488;
  --text-faint: #6b6458;
  --accent: #e28a67;
  --accent-hi: #f0a17f;
  --sage: #92aa9b;
  --blue: #89a8b7;
  --line: rgba(226, 138, 103, 0.13);
  --line-soft: rgba(209, 206, 199, 0.07);
}
```

Application rules:

- Main background uses `--bg`.
- Cards and panels use `--surface-0` / `--surface-1`.
- Primary text uses `--text`, headings use `--text-strong`.
- Secondary text uses `--text-muted`.
- Thin borders use `--line-soft`; focused or active borders use `--line`.
- Main action buttons use `--accent`.
- Secondary buttons use dark surface and weak border.
- Avoid blue/purple dominance, bright white cards, strong gradients, and decorative blobs.

## Cleanup

Remove stale Anki-facing material from:

- `README.md`
- locale strings that reference notebooks or flashcards in ways that no longer match the UI

Keep:

- `notebookId` migration logic for one pass, because it protects old local data.

## Testing Strategy

The implementation should use test-first changes where practical.

Suggested test coverage:

- Wordbook migration creates default `contexts`, `source`, `definitionSnapshot`, and `updatedAt`.
- Adding an existing word updates or opens edit flow without duplicate entries.
- Import parser accepts optional context and definition columns.
- Summary selection prefers English explanation for the header line.
- Review card reveal prefers English short definition, then bilingual detail, then context and note.
- Anki strings no longer appear in active README sections or locale keys used by current UI.

Manual verification:

- Run TypeScript build.
- Run Rust tests or at least `cargo test` if Rust tests are added.
- Open the app locally and verify:
  - lookup header is English-first
  - context can be saved
  - saved context appears in review answer
  - Helm-inspired palette applies consistently

## Implementation Boundaries

This design is intended as one implementation plan with small tasks:

1. Add tests and helpers for English-first summary selection.
2. Extend wordbook types and migration.
3. Extend add/edit/import flows for context and snapshots.
4. Update lookup result page action area.
5. Update review reveal content.
6. Apply Helm-inspired color tokens.
7. Clean stale Anki documentation and locale residue.

The plan should not attempt automatic context capture or a full statistics redesign.
