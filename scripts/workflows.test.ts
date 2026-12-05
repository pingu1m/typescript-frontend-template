import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import { ROOT } from "./gate.ts";

/** A `uses:` line pinned to a full commit id, with the release it names in a trailing comment. */
const PINNED = /^\s*(?:- )?uses: [\w.-]+\/[\w./-]+@[0-9a-f]{40} # v\d+(?:\.\d+)*$/;

test("every action in every workflow is pinned to a commit id", () => {
  const dir = join(ROOT, ".github", "workflows");
  const unpinned = readdirSync(dir)
    .filter((name) => /\.ya?ml$/.test(name))
    .flatMap((name) =>
      readFileSync(join(dir, name), "utf8")
        .split("\n")
        .filter((line) => /^\s*(?:- )?uses:/.test(line) && !PINNED.test(line))
        .map((line) => `${name}: ${line.trim()}`),
    );
  expect(unpinned).toEqual([]);
});
