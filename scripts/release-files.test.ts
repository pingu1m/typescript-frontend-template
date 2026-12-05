import { expect, test } from "vitest";
import { releaseProblems } from "./release-files.ts";

/** A version file as the build writes it. */
const VERSION = '{"commit":"0123456789abcdef0123456789abcdef01234567"}\n';
/** The cache rule from `public/_headers`. */
const HEADERS = "/assets/*\n  Cache-Control: public, max-age=31536000, immutable\n";

test("hashed assets, a commit stamp and the cache rule pass", () => {
  expect(releaseProblems(["index-CmyVizA3.js", "index-Dcx-aQvc.css"], VERSION, HEADERS)).toEqual(
    [],
  );
});

test("a build made without git passes with the unknown commit", () => {
  expect(releaseProblems(["index-CmyVizA3.js"], '{"commit":"unknown"}', HEADERS)).toEqual([]);
});

test("an asset without a content hash fails", () => {
  expect(releaseProblems(["index.js"], VERSION, HEADERS)).toEqual([
    "dist/assets/index.js: no content hash in the name; it can't be cached forever",
  ]);
});

test("an empty asset folder fails instead of passing vacuously", () => {
  expect(releaseProblems([], VERSION, HEADERS)).toHaveLength(1);
});

test.each([
  ["missing", undefined],
  ["not JSON", "{"],
  ["without a commit", "{}"],
  ["with a short commit", '{"commit":"0123abc"}'],
  ["with a number", '{"commit":7}'],
  ["null", "null"],
])("a version file %s fails", (_why, text) => {
  expect(releaseProblems(["index-CmyVizA3.js"], text, HEADERS)).toEqual([
    'dist/version.json: needs {"commit": "<40-character commit id>"}',
  ]);
});

test.each([
  ["missing", undefined],
  ["without the immutable rule", "/assets/*\n  Cache-Control: no-cache\n"],
])("a headers file %s fails", (_why, text) => {
  expect(releaseProblems(["index-CmyVizA3.js"], VERSION, text)).toEqual([
    "dist/_headers: needs the one-year immutable cache rule for /assets/*",
  ]);
});
