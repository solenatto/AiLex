import { atomWithStorage } from "jotai/utils";

/** Cached word-root/affix analyses keyed by lowercase word. */
export const wordRootsAtom = atomWithStorage<Record<string, string>>(
  "ailex-wordroots",
  {}
);
