import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test, vi } from "vitest";
import { FAST_GATES, runGates } from "./gate.ts";

test("without node_modules the gate stops at once and asks for an install", () => {
  const root = mkdtempSync(join(tmpdir(), "gate-"));
  const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
  try {
    const results = runGates(root, false);
    expect(results.map((result) => [result.name, result.passed])).toEqual([["install", false]]);
    expect(log).toHaveBeenCalledWith(
      "!! node_modules/.bin is missing; run `pnpm install --frozen-lockfile` first",
    );
  } finally {
    log.mockRestore();
    rmSync(root, { recursive: true, force: true });
  }
});

test("the fast gate skips the network and the build, and only it lints with a cache", () => {
  expect(FAST_GATES.map((gate) => gate.name)).toEqual([
    "format",
    "tidy",
    "spec-evidence",
    "spec-ears",
    "typos",
    "types",
    "types-tooling",
    "types-e2e",
    "core-purity",
    "lint",
    "boundaries",
    "knip",
    "test",
  ]);
  const lint = FAST_GATES.find((gate) => gate.name === "lint")?.check;
  expect(lint).toEqual([
    "eslint",
    "--max-warnings",
    "0",
    "--cache",
    "--cache-location",
    "node_modules/.cache/eslint/",
    ".",
  ]);
});
