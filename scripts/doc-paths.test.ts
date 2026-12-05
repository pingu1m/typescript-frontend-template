import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { checkDocPaths, docPaths } from "./doc-paths.ts";
import { ROOT } from "./gate.ts";

test("doc paths skip code blocks, commands and patterns", () => {
  const text = [
    "See `src/domain/account.ts` and `docs/`.",
    "Run `pnpm tidy` on `src/*/index.ts` or `<domain>/x`.",
    "```bash",
    "cat `src/ghost.ts`",
    "```",
  ].join("\n");
  expect(docPaths(text)).toEqual(["src/domain/account.ts", "docs/"]);
});

test("a doc naming a missing path fails", () => {
  const root = mkdtempSync(join(tmpdir(), "tidy-docs-"));
  try {
    mkdirSync(join(root, "docs", "adr"), { recursive: true });
    mkdirSync(join(root, "plans"));
    mkdirSync(join(root, "src", "real"), { recursive: true });
    mkdirSync(join(root, "dist"));
    writeFileSync(
      join(root, "AGENTS.md"),
      "`src/real/` `src/gone.ts` `dist/out.js` `elsewhere/x` `/init`\n",
    );
    writeFileSync(join(root, "docs", "page.md"), "`./src/real` `docs/missing.md`\n");
    writeFileSync(join(root, "docs", "adr", "0002-x.md"), "Enforced by `src/real/rule.ts`\n");
    writeFileSync(join(root, "plans", "12-x.md"), "Touches `src/real/` and `src/old.ts`\n");
    expect(checkDocPaths(root).sort()).toEqual([
      "/AGENTS.md: `src/gone.ts` does not exist; fix or drop the reference",
      "/docs/adr/0002-x.md: `src/real/rule.ts` does not exist; fix or drop the reference",
      "/docs/page.md: `docs/missing.md` does not exist; fix or drop the reference",
      "/plans/12-x.md: `src/old.ts` does not exist; fix or drop the reference",
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("every path the docs of this repository name exists", () => {
  expect(checkDocPaths(ROOT)).toEqual([]);
});
