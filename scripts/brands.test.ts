/**
 * A branded type is made only in the file that declares it. A brand is erased at runtime, so an
 * `as Amount` assertion, a type guard `x is Amount` that checks nothing, or a `z.custom<Amount>()`
 * schema anywhere else would make one without its smart constructor. The lint bans `as` but can be
 * suppressed, and sees neither of the other two (docs/domain-modeling.md).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ROOT } from "./gate.ts";
import { listFiles } from "./spec-evidence.ts";

/** A file's path relative to the root, and its text. */
type Source = readonly [string, string];

/** `export type Amount = bigint & { readonly [amountBrand]: true };` names the brand `Amount`. */
const BRAND_DECLARATION = /^export type (\w+) = .*\{ readonly \[\w+\]: true \}/gm;

/** A comment line, where the words "is Amount" are prose. */
const COMMENT_LINE = /^\s*(\/\/|\/\*|\*)/;

/** Each brand's name and the file that declares it. */
function brandsIn(files: readonly Source[]): Map<string, string> {
  const brands = new Map<string, string>();
  for (const [shown, text] of files) {
    for (const match of text.matchAll(BRAND_DECLARATION)) {
      if (match[1] !== undefined) brands.set(match[1], shown);
    }
  }
  return brands;
}

/** One problem per line outside a brand's own file that asserts, guards or customizes it. */
function brandProblems(files: readonly Source[]): string[] {
  return [...brandsIn(files)].flatMap(([brand, home]) => {
    const making = new RegExp(`\\b(as|is)\\s+${brand}\\b|custom<\\s*${brand}\\b`);
    return files
      .filter(([shown]) => shown !== home)
      .flatMap(([shown, text]) =>
        text
          .split("\n")
          .flatMap((line, index) =>
            !COMMENT_LINE.test(line) && making.test(line)
              ? [`${shown}:${String(index + 1)}: makes ${brand} outside ${home}`]
              : [],
          ),
      );
  });
}

/** A brand's home file, as `src/domain/money.ts` declares `Amount`. */
const HOME: Source = [
  "src/domain/money.ts",
  [
    "declare const amountBrand: unique symbol;",
    "export type Amount = bigint & { readonly [amountBrand]: true };",
    "function isAmount(units: bigint): units is Amount {",
  ].join("\n"),
];

test.each([
  "const fake = 5n as Amount;",
  "const fake = value as unknown as Amount;",
  "function trust(units: bigint): units is Amount {",
  "const schema = z.custom<Amount>(() => true);",
])("%j outside the brand's file is refused", (line) => {
  expect(brandProblems([HOME, ["src/app/codec.ts", line]])).toEqual([
    "src/app/codec.ts:1: makes Amount outside src/domain/money.ts",
  ]);
});

test("constructors, type uses and prose pass", () => {
  const text = [
    "const parsed: Amount | undefined = amount(units);",
    "type Pair = readonly [Amount, AmountView];",
    " * The balance is Amount-sized; this is Amount in prose.",
  ].join("\n");
  expect(brandProblems([HOME, ["src/app/codec.ts", text]])).toEqual([]);
});

test("every brand in src is made only in the file that declares it", () => {
  const files = listFiles(join(ROOT, "src"), (name) => /\.tsx?$/.test(name)).map((file): Source => [
    file.slice(ROOT.length),
    readFileSync(file, "utf8"),
  ]);
  const symbols = files.flatMap(([, text]) => [
    ...text.matchAll(/declare const \w+: unique symbol/g),
  ]);
  expect(brandsIn(files).size).toBe(symbols.length);
  expect(brandProblems(files)).toEqual([]);
});
