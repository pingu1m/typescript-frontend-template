/**
 * The golden corpus in `contracts/events/ledger/`: stored histories exactly as older builds wrote
 * them to the browser. Every one must still decode and replay to its recorded state, whatever the
 * codec's current version. The files are append-only (`scripts/append-only.ts`).
 */
import { expect, test } from "vitest";
import { balanceOf, replay } from "../domain/index.ts";
import { decodeHistory } from "./codec.ts";

const histories = import.meta.glob<string>("../../contracts/events/ledger/*/0*.json", {
  query: "?raw",
  import: "default",
  eager: true,
});

const expectedStates = import.meta.glob<string>(
  "../../contracts/events/ledger/*/expected-state.json",
  { query: "?raw", import: "default", eager: true },
);

/** The recorded state for the history at `path`, from its folder's `expected-state.json`. */
function expectedFor(path: string): unknown {
  const folder = path.slice(0, path.lastIndexOf("/"));
  const name = path.slice(path.lastIndexOf("/") + 1);
  const parsed: unknown = JSON.parse(expectedStates[`${folder}/expected-state.json`] ?? "{}");
  return typeof parsed === "object" && parsed !== null
    ? Object.entries(parsed).find(([key]) => key === name)?.[1]
    : undefined;
}

test("the corpus has histories and one expected state per folder", () => {
  expect(Object.keys(histories).length).toBeGreaterThanOrEqual(3);
  expect(Object.keys(expectedStates).length).toBeGreaterThan(0);
});

test.each(Object.entries(histories))("%s replays to its recorded state", (path, text) => {
  const decoded = decodeHistory(text);
  if (!decoded.ok) throw new Error(`${path} no longer decodes: ${decoded.error}`);
  const account = replay(decoded.value);
  if (!account.ok) throw new Error(`${path} no longer replays`);
  expect({
    status: account.value.status.kind,
    balance: balanceOf(account.value).toString(),
    applied: [...account.value.applied],
  }).toEqual(expectedFor(path));
});

test("every expected state names a history in its folder", () => {
  for (const [path, text] of Object.entries(expectedStates)) {
    const folder = path.slice(0, path.lastIndexOf("/"));
    const parsed: unknown = JSON.parse(text);
    const names = typeof parsed === "object" && parsed !== null ? Object.keys(parsed) : [];
    expect(names.length).toBeGreaterThan(0);
    for (const name of names) {
      expect(histories, `${path} names ${name}`).toHaveProperty([`${folder}/${name}`]);
    }
  }
});
