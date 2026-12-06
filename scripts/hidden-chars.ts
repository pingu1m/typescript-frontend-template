/**
 * No tracked text file holds a zero-width, bidirectional control or Unicode tag character. They are
 * invisible in an editor and in a diff, so instructions hidden with them in an agent's rules file reach the
 * agent while the reviewer sees nothing (the "Rules File Backdoor"; docs/security.md).
 */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Zero-width space to right-to-left mark (U+200B–U+200F), the bidi embeddings and overrides
 * (U+202A–U+202E), the word joiner and invisible operators (U+2060–U+2064), the bidi isolates
 * (U+2066–U+2069), the byte-order mark (U+FEFF) and the Tags block (U+E0000–U+E007F), which spells
 * out hidden ASCII text.
 */
const HIDDEN = /[\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u2069\uFEFF\u{E0000}-\u{E007F}]/u;

/** A NUL byte marks a binary file, which has no lines to read. */
const BINARY = "\u0000";

/** One problem per line holding a hidden character, naming the first one's code point. */
export function hiddenCharacterProblems(shown: string, text: string): string[] {
  if (text.includes(BINARY)) return [];
  return text.split("\n").flatMap((line, index) => {
    const found = HIDDEN.exec(line)?.[0];
    if (found === undefined) return [];
    const code = (found.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(4, "0");
    return [
      `${shown}:${String(index + 1)}: hidden character U+${code}; delete it or write it as an escape`,
    ];
  });
}

/** Every file git tracks, checked for hidden characters. */
export function checkHiddenCharacters(root: string): string[] {
  const tracked = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" })
    .split(BINARY)
    .filter((path) => path !== "" && existsSync(join(root, path)));
  return tracked.flatMap((path) =>
    hiddenCharacterProblems(`/${path}`, readFileSync(join(root, path), "utf8")),
  );
}
