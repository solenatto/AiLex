import { atom } from "jotai";
import { atomWithStorage } from "jotai/utils";
import {
  WordbookEntry,
  WordbookFilter,
  MasteryLevel,
  Sm2Quality,
  sm2Review,
  isDue,
  defaultSm2State,
} from "@/shared/types/wordbook";

// Migrate old entries that don't have sm2 field
export function migrateEntry(entry: WordbookEntry & { notebookId?: string }): WordbookEntry {
  const { notebookId: _, ...rest } = entry as WordbookEntry & { notebookId?: string };
  if ((rest as WordbookEntry).sm2) return rest as WordbookEntry;
  return { ...(rest as WordbookEntry), sm2: defaultSm2State() };
}

// Storage atoms
export const wordbookEntriesAtom = atomWithStorage<WordbookEntry[]>(
  "ailex-wordbook-entries",
  []
);

export const wordbookFilterAtom = atom<WordbookFilter>({
  tag: null,
  search: "",
  mastery: null,
});

// Derived atoms
export const allTagsAtom = atom<string[]>((get) => {
  const entries = get(wordbookEntriesAtom);
  const tagSet = new Set<string>();
  for (const entry of entries) {
    for (const tag of entry.tags) {
      tagSet.add(tag);
    }
  }
  return Array.from(tagSet).sort();
});

export const filteredEntriesAtom = atom<WordbookEntry[]>((get) => {
  const entries = get(wordbookEntriesAtom);
  const filter = get(wordbookFilterAtom);

  return entries.filter((entry) => {
    if (filter.tag && !entry.tags.includes(filter.tag)) return false;
    if (filter.mastery !== null && entry.mastery !== filter.mastery) return false;
    if (filter.search) {
      const s = filter.search.toLowerCase();
      return (
        entry.word.toLowerCase().includes(s) ||
        entry.note.toLowerCase().includes(s) ||
        entry.tags.some((t) => t.toLowerCase().includes(s))
      );
    }
    return true;
  });
});

// SM-2 derived atoms
export const dueEntriesAtom = atom<WordbookEntry[]>((get) => {
  const entries = get(wordbookEntriesAtom);
  return entries.filter((e) => e.sm2 && isDue(e.sm2));
});

export const dueCountAtom = atom<number>((get) => {
  return get(dueEntriesAtom).length;
});

export const streakAtom = atom<number>((get) => {
  const entries = get(wordbookEntriesAtom);
  if (entries.length === 0) return 0;

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const reviewedDates = new Set<string>();
  for (const entry of entries) {
    if (entry.lastReviewedAt) {
      const d = new Date(entry.lastReviewedAt);
      d.setHours(0, 0, 0, 0);
      reviewedDates.add(d.toISOString());
    }
  }

  // Start from today if reviewed today, otherwise fall back to yesterday so
  // the streak stays alive when the user hasn't reviewed yet on the current day.
  let startDate: Date | null = null;
  if (reviewedDates.has(today.toISOString())) {
    startDate = today;
  } else {
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (reviewedDates.has(yesterday.toISOString())) {
      startDate = yesterday;
    }
  }

  if (!startDate) return 0;

  let streak = 0;
  const checkDate = new Date(startDate);
  while (reviewedDates.has(checkDate.toISOString())) {
    streak++;
    checkDate.setDate(checkDate.getDate() - 1);
  }

  return streak;
});

// Action atoms
export const addWordbookEntryAtom = atom(
  null,
  (_get, set, payload: Omit<WordbookEntry, "addedAt" | "reviewCount" | "lastReviewedAt" | "mastery" | "sm2">) => {
    const newEntry: WordbookEntry = {
      ...payload,
      mastery: 0,
      addedAt: new Date().toISOString(),
      reviewCount: 0,
      lastReviewedAt: null,
      sm2: defaultSm2State(),
    };
    set(wordbookEntriesAtom, (prev) => {
      // Prevent duplicates
      const exists = prev.some((e) => e.word === payload.word);
      if (exists) return prev;
      return [newEntry, ...prev];
    });
  }
);

export const updateWordbookEntryAtom = atom(
  null,
  (_get, set, payload: { word: string } & Partial<WordbookEntry>) => {
    set(wordbookEntriesAtom, (prev) =>
      prev.map((e) =>
        e.word === payload.word ? { ...e, ...payload } : e
      )
    );
  }
);

export const removeWordbookEntryAtom = atom(
  null,
  (_get, set, word: string) => {
    set(wordbookEntriesAtom, (prev) =>
      prev.filter((e) => e.word !== word)
    );
  }
);

export const removeWordbookEntriesAtom = atom(
  null,
  (_get, set, words: string[]) => {
    const wordSet = new Set(words);
    set(wordbookEntriesAtom, (prev) =>
      prev.filter((e) => !wordSet.has(e.word))
    );
  }
);

export const setMasteryAtom = atom(
  null,
  (_get, set, payload: { word: string; mastery: MasteryLevel }) => {
    set(wordbookEntriesAtom, (prev) =>
      prev.map((e) =>
        e.word === payload.word
          ? {
              ...e,
              mastery: payload.mastery,
              reviewCount: e.reviewCount + 1,
              lastReviewedAt: new Date().toISOString(),
            }
          : e
      )
    );
  }
);

// SM-2 review action
export const sm2ReviewAtom = atom(
  null,
  (_get, set, payload: { word: string; quality: Sm2Quality }) => {
    set(wordbookEntriesAtom, (prev) =>
      prev.map((e) => {
        if (e.word !== payload.word) return e;
        const sm2 = e.sm2 || defaultSm2State();
        const newSm2 = sm2Review(sm2, payload.quality);
        // Map SM-2 quality to mastery level for backward compat
        const masteryMap: MasteryLevel =
          payload.quality <= 1 ? 1 :
          payload.quality === 2 ? 2 :
          payload.quality === 3 ? 3 :
          4;
        return {
          ...e,
          sm2: newSm2,
          mastery: masteryMap,
          reviewCount: e.reviewCount + 1,
          lastReviewedAt: new Date().toISOString(),
        };
      })
    );
  }
);

export const importEntriesAtom = atom(
  null,
  (_get, set, entries: WordbookEntry[]) => {
    set(wordbookEntriesAtom, (prev) => {
      const existingWords = new Set(prev.map((e) => e.word));
      const newEntries = entries
        .filter((e) => !existingWords.has(e.word))
        .map((e) => (e.sm2 ? e : { ...e, sm2: defaultSm2State() }));
      return [...newEntries, ...prev];
    });
  }
);

// Reset an entry's SM-2 state (for "learn again" feature)
export const resetSm2Atom = atom(
  null,
  (_get, set, word: string) => {
    set(wordbookEntriesAtom, (prev) =>
      prev.map((e) =>
        e.word === word
          ? { ...e, sm2: defaultSm2State(), mastery: 0, reviewCount: 0 }
          : e
      )
    );
  }
);
