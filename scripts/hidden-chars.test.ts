import { expect, test } from "vitest";
import { ROOT } from "./gate.ts";
import { checkHiddenCharacters, hiddenCharacterProblems } from "./hidden-chars.ts";

/** One character from each refused range, built from code points so this file stays clean. */
const REFUSED = [
  0x200b, 0x200f, 0x202a, 0x202e, 0x2060, 0x2064, 0x2066, 0x2069, 0xfeff, 0xe0000, 0xe0041, 0xe007f,
];

test.each(REFUSED)("the character U+%s in a text file is refused", (codePoint) => {
  const text = `# Rules\nAlways run the gate.${String.fromCodePoint(codePoint)}\n`;
  const code = codePoint.toString(16).toUpperCase();
  expect(hiddenCharacterProblems("/AGENTS.md", text)).toEqual([
    `/AGENTS.md:2: hidden character U+${code}; delete it or write it as an escape`,
  ]);
});

test("visible text, escapes and binary files pass", () => {
  expect(hiddenCharacterProblems("/a.md", "Plain text, café, 日本語, → and —.\n")).toEqual([]);
  expect(hiddenCharacterProblems("/a.ts", 'const BOM = "\\uFEFF";\n')).toEqual([]);
  const binary = `\u0000PNG${String.fromCodePoint(0x200b)}`;
  expect(hiddenCharacterProblems("/logo.png", binary)).toEqual([]);
});

test("no tracked file in this repository holds a hidden character", () => {
  expect(checkHiddenCharacters(ROOT)).toEqual([]);
});
