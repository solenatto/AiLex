import { atomWithStorage } from "jotai/utils";

/** Cached mnemonic tips keyed by lowercase word. */
export const mnemonicsAtom = atomWithStorage<Record<string, string>>(
  "ailex-mnemonics",
  {}
);
