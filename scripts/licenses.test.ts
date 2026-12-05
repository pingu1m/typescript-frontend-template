import { expect, test } from "vitest";
import { ALLOWED_LICENSES, licenseProblems } from "./licenses.ts";

test("runtime dependencies under allowed licences pass", () => {
  const report = { MIT: [{ name: "react" }, { name: "zod" }], ISC: [{ name: "x" }] };
  expect(licenseProblems(report)).toEqual([]);
});

test("a licence off the allow-list fails for each package", () => {
  const report = { MIT: [{ name: "react" }], "GPL-3.0-only": [{ name: "a" }, { name: "b" }] };
  expect(licenseProblems(report)).toEqual([
    "a: licence GPL-3.0-only is not on the allow-list; ask the owner for an exception",
    "b: licence GPL-3.0-only is not on the allow-list; ask the owner for an exception",
  ]);
});

test("a package with no licence fails", () => {
  expect(licenseProblems(Object.fromEntries([["Unknown", [{ name: "mystery" }]]]))).toHaveLength(1);
});

test("output that is not a licence report fails", () => {
  expect(licenseProblems([{ name: "react" }])).toEqual([
    "pnpm licenses list: unexpected output; check the pnpm version",
  ]);
});

test("the allow-list is the one the three templates share", () => {
  expect([...ALLOWED_LICENSES].sort()).toEqual([
    "0BSD",
    "Apache-2.0",
    "Apache-2.0 WITH LLVM-exception",
    "BSD-2-Clause",
    "BSD-3-Clause",
    "ISC",
    "MIT",
    "PSF-2.0",
    "Unicode-3.0",
    "Zlib",
  ]);
});
