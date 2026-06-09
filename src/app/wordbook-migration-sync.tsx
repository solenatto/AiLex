import { useEffect, useRef } from "react";
import { useAtom } from "jotai";
import { wordbookEntriesAtom, migrateEntry } from "@/shared/state/wordbook";

/**
 * Runs once on mount to migrate legacy wordbook entries to the current schema:
 * - adds sm2 state to entries that are missing it
 * - strips the obsolete `notebookId` field
 *
 * Writing back to the atom here (inside a useEffect) is safe because it
 * happens after the first render, not during atom read, so it won't cause
 * infinite loops or Jotai warnings.
 */
export function WordbookMigrationSync() {
  const [entries, setEntries] = useAtom(wordbookEntriesAtom);
  const migrated = useRef(false);

  useEffect(() => {
    if (migrated.current) return;
    migrated.current = true;

    const needsMigration = entries.some((e) => !e.sm2 || "notebookId" in e);
    if (needsMigration) {
      setEntries(entries.map(migrateEntry));
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return null;
}
