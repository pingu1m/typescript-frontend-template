import { expect, test } from "vitest";
import { evidenceRows } from "./spec-evidence.ts";

test("only tables with an Evidence column yield invariants", () => {
  const markdown = [
    "| Command | Effect |",
    "|---|---|",
    "| `open` | opens |",
    "",
    "| Id | Invariant | Evidence |",
    "|---|---|---|",
    "| `replay-matches` | replay reproduces state | property `replaying the log reproduces the state` |",
  ].join("\n");
  expect(evidenceRows(markdown)).toEqual([
    ["replay-matches", "property `replaying the log reproduces the state`"],
  ]);
});
